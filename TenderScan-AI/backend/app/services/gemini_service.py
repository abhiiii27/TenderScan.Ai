import logging
import re
import time
from google import genai
from google.genai import types
from google.genai.errors import APIError
from pydantic import ValidationError
from app.core.config import Settings
from app.schemas.tender import (
    ChatResponse,
    ChunkExtractionLLM,
    ExtractedRequirementLLM,
    RiskItem,
    TenderMetadata,
)
from app.services.pdf_processor import PageText, chunk_pages

logger = logging.getLogger(__name__)


class GeminiNotConfiguredError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing from backend configuration."""


class GeminiAuthError(RuntimeError):
    """Raised when the configured Gemini API key is rejected."""


class GeminiRateLimitError(RuntimeError):
    """Raised when Gemini API rate limits or quota are exceeded."""


class GeminiUnavailableError(RuntimeError):
    """Raised when Gemini API models are temporarily unavailable (503/504)."""


class GeminiAPIError(RuntimeError):
    """Raised on unrecoverable Gemini API or schema validation failures."""


def _get_client(settings: Settings) -> genai.Client:
    if not settings.gemini_api_key or settings.gemini_api_key == "your_gemini_api_key_here":
        raise GeminiNotConfiguredError(
            "GEMINI_API_KEY is not configured on the backend server."
        )
    return genai.Client(
        api_key=settings.gemini_api_key,
        http_options=types.HttpOptions(timeout=30_000),
    )


def _format_pages(pages: list[PageText]) -> str:
    return "\n\n".join(f"[PAGE {p.page_number}]\n{p.text}" for p in pages if p.text.strip())


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.strip().lower())


def _strip_json_fences(raw: str) -> str:
    cleaned = raw.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return cleaned.strip()


def _generate_with_retry(
    client: genai.Client,
    models: str | list[str],
    prompt: str,
    schema: type,
    max_attempts: int = 2,
) -> str:
    """Call Gemini generate_content with exponential backoff and model fallback on 503/504/404."""
    model_list = [models] if isinstance(models, str) else list(models)
    last_exc: Exception | None = None
    saw_unavailable = False

    for model_idx, model in enumerate(model_list):
        for attempt in range(1, max_attempts + 1):
            try:
                response = client.models.generate_content(
                    model=model,
                    contents=prompt,
                    config=types.GenerateContentConfig(
                        response_mime_type="application/json",
                        response_schema=schema,
                        temperature=0.1,
                    ),
                )
                text = _strip_json_fences(response.text or "")
                if not text:
                    raise GeminiAPIError("Gemini returned an empty response.")
                return text
            except APIError as exc:
                last_exc = exc
                code = getattr(exc, "code", None)
                if code in (401, 403):
                    logger.error("Gemini authentication failed (HTTP %s).", code)
                    raise GeminiAuthError("Gemini API authentication failed. Check server credentials.") from exc
                if code == 429:
                    if attempt == max_attempts:
                        logger.warning("Gemini rate limit exhausted on %s.", model)
                        raise GeminiRateLimitError("AI service rate limit exceeded. Please try again shortly.") from exc
                    wait_s = 2 ** attempt
                    logger.warning("Gemini rate limited (429) on %s; retrying in %ss.", model, wait_s)
                    time.sleep(wait_s)
                    continue
                if code in (500, 502, 503, 504):
                    saw_unavailable = True
                    if attempt < max_attempts:
                        wait_s = 2 ** attempt
                        logger.warning("Gemini transient server error (%s) on %s; retrying in %ss.", code, model, wait_s)
                        time.sleep(wait_s)
                        continue
                    if model_idx + 1 < len(model_list):
                        logger.warning("Model %s returned %s after %s attempts; failing over to %s.", model, code, attempt, model_list[model_idx + 1])
                        break
                    logger.error("All Gemini models unavailable (last HTTP %s on %s).", code, model)
                    raise GeminiUnavailableError(
                        "The AI model is temporarily overloaded (503). Please try again in a few moments."
                    ) from exc
                if code == 404 and model_idx + 1 < len(model_list):
                    logger.warning("Model %s returned 404; failing over to %s.", model, model_list[model_idx + 1])
                    break
                logger.error("Gemini API error (HTTP %s) on %s.", code, model)
                raise GeminiAPIError("AI analysis service encountered an error. Please try again.") from exc
            except GeminiAPIError:
                raise
            except Exception as exc:
                last_exc = exc
                if attempt < max_attempts:
                    wait_s = 2 ** attempt
                    logger.warning("Transient error calling Gemini %s (%s); retrying in %ss.", model, type(exc).__name__, wait_s)
                    time.sleep(wait_s)
                    continue
                if model_idx + 1 < len(model_list):
                    logger.warning("Model %s failed (%s); failing over to %s.", model, type(exc).__name__, model_list[model_idx + 1])
                    break
                logger.error("Gemini call failed after %s attempts on %s: %s", attempt, model, type(exc).__name__)
                raise GeminiUnavailableError("AI analysis service is temporarily unavailable. Please try again.") from exc

    if saw_unavailable:
        raise GeminiUnavailableError("The AI model is temporarily overloaded (503). Please try again in a few moments.") from last_exc
    raise GeminiAPIError("AI analysis failed.") from last_exc


def analyze_tender_pages(
    pages: list[PageText],
    filename: str,
    settings: Settings,
) -> tuple[list[ExtractedRequirementLLM], TenderMetadata, list[RiskItem], list[str]]:
    """
    Analyze all tender pages using page-aware chunking and Gemini structured output.
    Returns deduplicated requirements, merged metadata, risks, and required documents.
    """
    client = _get_client(settings)
    chunks = chunk_pages(pages, max_chars=24000, overlap_pages=1)
    if not chunks:
        return [], TenderMetadata(tender_title=filename), [], []

    all_reqs: dict[str, ExtractedRequirementLLM] = {}
    all_risks: dict[str, RiskItem] = {}
    all_docs: dict[str, str] = {}
    merged_metadata = TenderMetadata(tender_title=filename)

    for idx, chunk in enumerate(chunks, start=1):
        formatted = _format_pages(chunk)
        if not formatted.strip():
            continue

        min_page = chunk[0].page_number
        max_page = chunk[-1].page_number

        prompt = f"""
You are a senior government procurement and compliance analyst.
Analyze the following tender pages (Pages {min_page} to {max_page} of "{filename}").

Extract:
1. All explicit requirements, eligibility criteria, submission conditions, and obligations. Classify each as:
   - category: Technical | Financial | Legal | Eligibility | Administrative | Other
   - obligation_type:
     * Mandatory ("shall", "must", "mandatory", "required to", "compulsory")
     * Optional ("may", "desirable", "preferred", "optional")
     * Conditional ("if", "where applicable", "subject to", "in the event")
   - priority: High | Medium | Low
   - page_number: Exact integer page number from the [PAGE N] marker (between {min_page} and {max_page})
   - keyword: Trigger modal/obligation word or phrase
   - supporting_quote: Exact verbatim snippet from the text supporting this requirement
   - reasoning: Brief explanation distinguishing explicit tender text from compliance impact
2. Key tender metadata if present in these pages:
   - tender_title (include tender reference/RFP number if stated)
   - issuing_authority
   - emd_amount
   - minimum_turnover
   - experience_required
   - submission_deadline
   - validity_period
3. Potential compliance/commercial risks (e.g., strict liquidated damages, short deadlines, unlimited liability, heavy EMD/bank guarantee) with exact page_number and supporting_quote.
4. List of required submission documents (e.g., "ISO 9001 Certificate", "Audited Financial Statements", "EMD Receipt", "Power of Attorney").

CRITICAL RULES:
- Never invent page numbers or supporting quotes.
- Only extract information grounded in the provided pages.

TENDER TEXT (Chunk {idx}/{len(chunks)}):
{formatted}
""".strip()

        raw_json = _generate_with_retry(client, settings.gemini_model_candidates, prompt, ChunkExtractionLLM)
        try:
            parsed = ChunkExtractionLLM.model_validate_json(raw_json)
        except ValidationError as exc:
            logger.warning("Chunk %s/%s failed Pydantic validation; retrying once.", idx, len(chunks))
            raw_json = _generate_with_retry(client, settings.gemini_model_candidates, prompt, ChunkExtractionLLM, max_attempts=1)
            try:
                parsed = ChunkExtractionLLM.model_validate_json(raw_json)
            except ValidationError as exc2:
                raise GeminiAPIError("AI returned an invalid structured response.") from exc2

        for req in parsed.requirements:
            req.page_number = max(min_page, min(max_page, req.page_number))
            key = _normalize_text(req.requirement)[:180]
            if key not in all_reqs:
                all_reqs[key] = req

        for risk in parsed.risks:
            risk.page_number = max(min_page, min(max_page, risk.page_number))
            rkey = _normalize_text(risk.title)
            if rkey not in all_risks:
                all_risks[rkey] = risk

        for doc_name in parsed.required_documents:
            cleaned = doc_name.strip()
            if cleaned:
                all_docs[cleaned.lower()] = cleaned

        if parsed.metadata:
            md = parsed.metadata
            if md.tender_title and md.tender_title != "Untitled Tender" and merged_metadata.tender_title == filename:
                merged_metadata.tender_title = md.tender_title
            for field_name in (
                "issuing_authority",
                "emd_amount",
                "minimum_turnover",
                "experience_required",
                "submission_deadline",
                "validity_period",
            ):
                val = getattr(md, field_name)
                if val and not getattr(merged_metadata, field_name):
                    setattr(merged_metadata, field_name, val)

    return (
        list(all_reqs.values()),
        merged_metadata,
        list(all_risks.values()),
        list(all_docs.values()),
    )


def answer_tender_question(
    pages: list[PageText],
    question: str,
    filename: str,
    settings: Settings,
) -> ChatResponse:
    """Answer a user question strictly grounded in the tender pages with page citations."""
    client = _get_client(settings)

    q_terms = {t for t in re.findall(r"[a-zA-Z0-9]{3,}", question.lower())}
    scored: list[tuple[int, PageText]] = []
    for p in pages:
        p_lower = p.text.lower()
        score = sum(1 for t in q_terms if t in p_lower)
        scored.append((score, p))

    scored.sort(key=lambda item: item[0], reverse=True)
    selected_pages = sorted([p for _, p in scored[:12]], key=lambda p: p.page_number)
    context_text = _format_pages(selected_pages)

    prompt = f"""
You are a Tender AI Assistant answering questions about "{filename}".
Answer ONLY using the provided tender pages. If the answer is not found in the provided pages, state clearly that it is not found in the scanned document.
Include exact page_number and verbatim quote citations for every factual claim.

QUESTION:
{question}

TENDER PAGES:
{context_text}
""".strip()

    raw_json = _generate_with_retry(client, settings.gemini_model_candidates, prompt, ChatResponse)
    try:
        return ChatResponse.model_validate_json(raw_json)
    except ValidationError as exc:
        raise GeminiAPIError("AI assistant returned an invalid response format.") from exc

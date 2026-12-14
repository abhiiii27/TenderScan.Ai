import logging
import re
from pydantic import BaseModel, Field
from google.genai import types
from app.core.config import Settings
from app.models.db_models import CompanyProfile, RequirementRecord, TenderDocument
from app.schemas.company import EligibilityItem, MissingDocumentItem
from app.services.gemini_service import GeminiNotConfiguredError, _get_client

logger = logging.getLogger(__name__)


class _EligibilityLLMBatch(BaseModel):
    items: list[EligibilityItem] = Field(default_factory=list)
    summary: str = ""


def _match_missing_documents(
    required_docs: list[str],
    company: CompanyProfile,
) -> list[MissingDocumentItem]:
    """Compare tender required submission documents against company documents and certifications."""
    company_docs = list(company.documents or [])
    certs = [c.lower() for c in (company.certifications or [])]
    results: list[MissingDocumentItem] = []

    for req_doc in required_docs:
        req_lower = req_doc.lower()
        req_tokens = [t for t in re.findall(r"[a-z0-9]+", req_lower) if len(t) > 2]

        matched_name: str | None = None
        for doc in company_docs:
            haystack = f"{doc.doc_type} {doc.filename} {doc.summary_text}".lower()
            if req_lower in haystack or (req_tokens and sum(1 for t in req_tokens if t in haystack) >= max(1, len(req_tokens) // 2)):
                matched_name = f"{doc.doc_type} ({doc.filename})"
                break

        if not matched_name:
            for cert in certs:
                if cert in req_lower or req_lower in cert:
                    matched_name = f"Profile Certification: {cert}"
                    break

        if matched_name:
            results.append(
                MissingDocumentItem(
                    document_name=req_doc,
                    status="PRESENT",
                    matched_company_doc=matched_name,
                )
            )
        else:
            results.append(
                MissingDocumentItem(
                    document_name=req_doc,
                    status="MISSING",
                    matched_company_doc=None,
                )
            )
    return results


def _deterministic_eligibility(
    requirements: list[RequirementRecord],
    company: CompanyProfile,
) -> tuple[list[EligibilityItem], str]:
    """
    Conservative rule-based eligibility fallback.
    Never marks PASS without explicit numeric/certification/document evidence.
    """
    items: list[EligibilityItem] = []
    certs_lower = [c.lower() for c in (company.certifications or [])]
    docs_text = " ".join(
        f"{d.doc_type} {d.filename} {d.summary_text}".lower()
        for d in (company.documents or [])
    )
    profile_text = f"{company.capabilities_summary} {company.past_projects_summary} {docs_text}".lower()

    for req in requirements:
        req_lower = req.requirement.lower()
        verdict = "NEEDS_VERIFICATION"
        evidence = "Insufficient automated evidence; requires human verification against company records."
        gap = "Verify supporting proof before bid submission."

        # Check ISO / certification mentions
        iso_matches = re.findall(r"iso\s*\d{4,5}", req_lower)
        if iso_matches:
            matched = [iso for iso in iso_matches if any(iso.replace(" ", "") in c.replace(" ", "") for c in certs_lower)]
            if matched:
                verdict = "PASS"
                evidence = f"Company profile lists matching certification(s): {', '.join(matched)}."
                gap = ""
            else:
                verdict = "FAIL"
                evidence = f"Company certifications ({company.certifications or []}) do not include {iso_matches}."
                gap = f"Missing required certification: {', '.join(iso_matches)}."

        # Check years of experience if explicitly mentioned
        elif years_match := re.search(r"(\d+)\s+years?\s+(?:of\s+)?experience", req_lower):
            needed_years = int(years_match.group(1))
            if company.years_in_operation >= needed_years:
                verdict = "PASS"
                evidence = f"Company years in operation ({company.years_in_operation}) meets >= {needed_years} years."
                gap = ""
            else:
                verdict = "FAIL"
                evidence = f"Company years in operation ({company.years_in_operation}) is below {needed_years} years."
                gap = f"Requires {needed_years} years; profile shows {company.years_in_operation}."

        # Check capability/document keyword overlap
        elif req.obligation_type == "Optional":
            verdict = "NEEDS_VERIFICATION"
            evidence = "Optional requirement; confirm if company wishes to include value-add response."
            gap = ""
        elif any(cert in req_lower for cert in certs_lower if len(cert) > 3):
            verdict = "PASS"
            evidence = "Matched against registered company certifications."
            gap = ""
        elif req.category == "Technical" and company.capabilities_summary and any(
            w in profile_text for w in re.findall(r"[a-z]{5,}", req_lower)[:5]
        ):
            verdict = "NEEDS_VERIFICATION"
            evidence = "Partial capability overlap found in company summary; confirm technical compliance."
            gap = "Confirm detailed technical specification compliance."

        items.append(
            EligibilityItem(
                requirement_id=req.id,
                requirement=req.requirement,
                category=req.category,
                obligation_type=req.obligation_type,
                page_number=req.page_number,
                verdict=verdict,  # type: ignore[arg-type]
                evidence=evidence,
                gap=gap,
            )
        )

    summary = (
        f"Evaluated {len(items)} tender requirements against {company.company_name} "
        f"({company.years_in_operation} yrs, ${company.annual_turnover_usd:,} turnover)."
    )
    return items, summary


def evaluate_tender_eligibility(
    tender: TenderDocument,
    requirements: list[RequirementRecord],
    company: CompanyProfile,
    settings: Settings,
) -> tuple[list[EligibilityItem], list[MissingDocumentItem], int, str, str]:
    """
    Evaluate company eligibility against tender requirements and detect missing documents.
    Returns (items, missing_docs, readiness_score, overall_verdict, summary).
    """
    missing_docs = _match_missing_documents(tender.required_documents_json or [], company)

    items: list[EligibilityItem] = []
    summary = ""

    # Use Gemini when configured for richer semantic matching on top requirements
    try:
        client = _get_client(settings)
        reqs_payload = [
            {
                "requirement_id": r.id,
                "requirement": r.requirement,
                "category": r.category,
                "obligation_type": r.obligation_type,
                "page_number": r.page_number,
            }
            for r in requirements[:60]
        ]
        company_payload = {
            "company_name": company.company_name,
            "years_in_operation": company.years_in_operation,
            "annual_turnover_usd": company.annual_turnover_usd,
            "certifications": company.certifications,
            "capabilities_summary": company.capabilities_summary,
            "past_projects_summary": company.past_projects_summary,
            "documents": [
                {"doc_type": d.doc_type, "filename": d.filename, "summary_text": d.summary_text}
                for d in (company.documents or [])
            ],
        }
        prompt = f"""
You are a strict procurement eligibility auditor.
Compare each tender requirement against the company profile and uploaded documents.
Rules:
- Return PASS ONLY when the company profile/documents provide explicit supporting evidence.
- Return FAIL when the company clearly does not meet a stated threshold or lacks a mandatory credential.
- Return NEEDS_VERIFICATION whenever evidence is ambiguous, missing from the profile, or requires human sign-off.
- Never claim PASS without citing concrete evidence from the company data.

COMPANY PROFILE:
{company_payload}

TENDER REQUIREMENTS:
{reqs_payload}
""".strip()
        resp = client.models.generate_content(
            model=settings.gemini_model,
            contents=prompt,
            config=types.GenerateContentConfig(
                response_mime_type="application/json",
                response_schema=_EligibilityLLMBatch,
                temperature=0.1,
            ),
        )
        parsed = _EligibilityLLMBatch.model_validate_json(resp.text or '{"items":[]}')
        if parsed.items:
            items = parsed.items
            summary = parsed.summary
    except GeminiNotConfiguredError:
        items, summary = _deterministic_eligibility(requirements, company)
    except Exception as exc:
        logger.warning("Gemini eligibility check failed, falling back to deterministic matcher: %s", exc)
        items, summary = _deterministic_eligibility(requirements, company)

    if not items:
        items, summary = _deterministic_eligibility(requirements, company)

    pass_count = sum(1 for i in items if i.verdict == "PASS")
    fail_count = sum(1 for i in items if i.verdict == "FAIL")
    needs_verif_count = sum(1 for i in items if i.verdict == "NEEDS_VERIFICATION")
    missing_count = sum(1 for d in missing_docs if d.status == "MISSING")

    total = max(1, len(items))
    doc_penalty = min(25, missing_count * 5)
    raw_score = round(((pass_count + 0.4 * needs_verif_count) / total) * 100) - doc_penalty
    readiness_score = max(0, min(100, raw_score))

    if fail_count == 0 and missing_count == 0 and readiness_score >= 75:
        overall_verdict = "READY"
    elif fail_count > 2 or readiness_score < 45:
        overall_verdict = "NOT_READY"
    else:
        overall_verdict = "CONDITIONAL"

    return items, missing_docs, readiness_score, overall_verdict, summary

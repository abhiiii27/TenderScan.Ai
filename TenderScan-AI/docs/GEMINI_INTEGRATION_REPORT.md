# TenderScan AI — Google Gemini API Integration Report

**Date:** December 10, 2026  
**Backend:** Python 3.13.7, FastAPI, Pydantic v2, SQLAlchemy 2.0  
**Official SDK:** `google-genai` `3.9.0`  
**Configured Model:** `gemini-3.5-flash` (configurable via `GEMINI_MODEL` in `backend/.env`)

---

## 1. SDK & Model Configuration

- **API Key Isolation:** `GEMINI_API_KEY` is stored exclusively in `TenderScan-AI/backend/.env` (git-ignored by `TenderScan-AI/.gitignore`), loaded via `pydantic-settings` (`app/core/config.py`), and never exposed to the Next.js frontend, browser bundle, or terminal logs.
- **Model Discovery & Fix:** The initial default `gemini-3-flash-preview` (and `gemini-2.5-flash`) returned HTTP `404 Not Found` on the live Gemini API for this key. Listing available models via `client.models.list()` confirmed `gemini-3.5-flash` is active and compatible; `GEMINI_MODEL` was updated to `gemini-3.5-flash` in `backend/.env`, `app/core/config.py`, and `.env.example`.
- **Timeout & Client Options:** Configured `types.HttpOptions(timeout=30_000)` (30s) on `genai.Client` to prevent indefinite socket hangs during upstream spikes.

---

## 2. Files Modified / Created

- `TenderScan-AI/.gitignore` — Ignores `.env`, `.env.*`, `*.db`, `.venv/`, `node_modules/`, `.next/`.
- `TenderScan-AI/.env.example` — Updated default `GEMINI_MODEL="gemini-3.5-flash"`.
- `TenderScan-AI/backend/.env` — Local-only backend environment file containing `GEMINI_API_KEY` (not committed).
- `TenderScan-AI/backend/app/core/config.py` — Updated default `gemini_model` to `"gemini-3.5-flash"`.
- `TenderScan-AI/backend/app/services/gemini_service.py` — Added `GeminiAuthError`, `GeminiRateLimitError`, `GeminiAPIError`, exponential-backoff retry loop (`_generate_with_retry`), markdown JSON fence stripping, Pydantic `ValidationError` retry, `HttpOptions(timeout=30_000)`, and strict anti-hallucination prompt rules.
- `TenderScan-AI/backend/app/api/tenders.py` — Added per-user in-memory rate limiting (`_enforce_rate_limit`) and safe HTTP status/message mapping (`429`, `502`, `503`) without exposing internal tracebacks or secrets.
- `TenderScan-AI/frontend/src/components/TenderAssistant.tsx` — Added visible loading indicator (`"Searching tender pages and generating cited answer..."`) while waiting for `/chat`.

---

## 3. Integration Status & Live API Test Results

### Backend Unit & API Suite (`pytest -v`)
- **Result:** **9/9 tests passed** (`test_pdf_processor.py`, `test_schemas_and_eligibility.py`, `test_api.py`).

### Live Gemini API End-to-End Verification (6-Page Tender PDF: `metro_cloud_rfp.pdf`)
- **`GET /api/v1/health`:** `200 OK` (`"gemini_configured": true`).
- **`POST /api/v1/tenders/analyze`:** `201 Created` (`tnd-fd5cc13aade7`).
  - **Metadata Extracted:** Title + RFP Ref (`Municipal Cloud Infrastructure & Cybersecurity Modernization (RFP No. GOV-IT-2026-042)`), Issuing Authority (`Department of Digital Services, Metro City`), EMD (`USD 25,000`), Minimum Turnover (`USD 2,000,000`), Experience (`5 years`), Submission Deadline (`2026-12-31 17:00 UTC`), Validity (`120 days from submission deadline`).
  - **Requirements & Classification:** `10` requirements extracted — `7 Mandatory`, `1 Optional`, `2 Conditional`.
  - **Risks & Required Documents:** `2` commercial/compliance risks (`p.5`) and `5` required submission documents extracted.
- **Evidence & Page-Number Verification:** **10 / 10** extracted `supporting_quote` strings matched verbatim against the exact original PDF page text (`page_number` 1–6).
- **`POST /api/v1/tenders/{id}/eligibility`:** `200 OK` against saved Company Profile (`Apex GovTech Solutions`): Readiness Score `22/100` (`NOT_READY`), `0 PASS / 2 FAIL / 8 NEEDS_VERIFICATION`, Missing Docs accurately flagged (`Audited Financial Statements: MISSING`, `EMD Bank Guarantee Receipt: MISSING`, `ISO 9001 Certificate: PRESENT`).
- **`POST /api/v1/tenders/{id}/chat`:** `200 OK` — Answered `"What is the EMD amount and submission deadline?"` with exact citations (`Page 1`, `Page 2`).
- **`GET /api/v1/tenders/{id}/report/pdf`:** `200 OK` (`11,595` bytes, valid `%PDF-` binary).

### Live Browser UI Verification (`http://localhost:3000`, `1280x800`)
- **SummaryDashboard & Compliance Matrix:** Passed (all 10 requirements, KPI cards, and Recharts bar/donut charts rendered).
- **RequirementDrawer:** Passed (Page number, Supporting Quote, Reasoning, and Audit Status controls rendered and closed cleanly).
- **Eligibility & Bid Readiness Tab:** Passed (`22/100 NOT_READY`, document checklist, and per-requirement statuses rendered).
- **Risks & Metadata Tab:** Passed (6 metadata fields and 2 High-severity risks rendered).
- **Tender AI Assistant Tab:** Triggered loading state, but during the browser test run Google's upstream `gemini-3.5-flash` endpoint experienced a transient `504 Gateway Timeout` + `503 Service Unavailable` spike, causing the 3-attempt retry loop with 60s timeout to exceed 104s. Lowered client timeout to `30_000ms` (30s) in `gemini_service.py` to bound worst-case wait times.

---

## 4. Errors Discovered & Fixes Applied

1. **404 Not Found on `gemini-3-flash-preview` / `gemini-2.5-flash`:** Replaced with active `gemini-3.5-flash` after querying `client.models.list()`.
2. **Upstream Hang / 504+503 Latency:** Added `HttpOptions(timeout=30_000)` and exponential-backoff retry handling (`_generate_with_retry`) plus a visible chat loading indicator in `TenderAssistant.tsx`.

---

## 5. Remaining Limitations

- **Upstream Model Availability Spikes:** `gemini-3.5-flash` and `gemini-3.5-flash-lite` can occasionally return transient `503`/`504` responses under high demand; retries mitigate this, and an optional fallback model list could be added later.
- **Scanned PDF OCR:** `paddleocr` is not installed in the Python 3.13 environment; scanned PDFs are detected and flagged with warnings rather than OCR-extracted.
- **In-Memory Rate Limiter:** `_enforce_rate_limit` uses process-local memory (sufficient for single-instance MVP; replace with Redis/gateway rate limiting for multi-worker production).

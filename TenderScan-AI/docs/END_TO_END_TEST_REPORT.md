# TenderScan AI — End-to-End Functional Verification Report

**Test Date:** December 14, 2026  
**Target System:** `TenderScan-AI/` (Next.js 15 Frontend on `http://localhost:3000` + FastAPI Backend on `http://localhost:8000`)  
**Credential State:** `GEMINI_API_KEY` configured in `TenderScan-AI/backend/.env` (`gemini_configured: true`, primary model `gemini-3.5-flash` with automatic failover to `gemini-3.5-flash-lite` / `gemini-3.6-flash`).

---

## 1. End-to-End Test Matrix

| # | Test Case | Expected Result | Actual Result | Status |
| :--- | :--- | :--- | :--- | :--- |
| 1 | **Frontend & Backend Running** | Next.js (`:3000`) and FastAPI (`:8000`) respond with HTTP 200. | `http://localhost:3000/` and `/company` returned HTTP `200`; `GET /api/v1/health` returned `{"status":"ok","service":"TenderScan AI API","gemini_configured":true}`. | **PASS** |
| 2 | **Frontend-to-Backend API Communication** | UI actions persist and load data from FastAPI/SQLite. | Browser upload (`POST /api/v1/tenders/analyze`), `Recent Scan History`, `Eligibility` check, `CSV`/`PDF` downloads, and `/company` profile (`Acme Tech`, `8` yrs, `$1,500,000`, `ISO 9001`) all communicated cleanly with FastAPI. | **PASS** |
| 3 | **PDF Upload & Validation** | Reject non-PDFs client-side & server-side; accept valid PDFs. | Browser rejected `invalid.txt` (`"Please select a valid PDF document."`) and kept `"Initialize Deep Scan"` disabled; `sample_gov_tender.pdf` enabled scan; `pytest` verified server-side HTTP `400` on non-PDFs. | **PASS** |
| 4 | **Page-by-Page PDF Text Extraction** | PyMuPDF extracts embedded text per page with 1-indexed page numbers. | Verified in `pytest` and live script on 25-page and 6-page PDFs (`page_number` 1–25 preserved). | **PASS** |
| 5 | **Large-Document Chunking & Overlap** | Multi-page PDFs split into overlapping chunks without dropping pages. | Verified via `chunk_pages` (`test_chunk_pages_never_drops_pages` in `pytest` + 25-page PDF check). | **PASS** |
| 6 | **Scanned PDF OCR Fallback** | Scanned PDFs trigger PaddleOCR or emit a clear warning. | Tested 1-page image-only PDF: `ocr_pages_count=0`, warning emitted: `"Pages [1] appear scanned/empty and OCR is unavailable or returned no text."` Live PaddleOCR not tested (`paddleocr` not installed in Python 3.13 venv). | **BLOCKED** (OCR engine not installed; warning verified) |
| 7 | **Live Gemini API Integration** | `POST /api/v1/tenders/analyze` calls Gemini and returns extracted data. | Live API returned `201 Created` in both `task-584` and browser (after automatic failover from `gemini-3.5-flash` 504/503 to `gemini-3.5-flash-lite`). Concurrent bursts triggered transient `429` rate limits. | **PASS** (with transient upstream 429/503 notes) |
| 8 | **Structured Extraction & Pydantic Validation** | `ChunkExtractionLLM` validates JSON output and metadata. | Extracted Title/RFP Ref, Issuing Authority, EMD (`USD 25,000`), Turnover (`USD 2,000,000`), Experience (`5 years`), Deadline (`2026-12-31 17:00 UTC`), Validity (`120 days`), 8 requirements, 2 risks, 7 required docs. `pytest` **10/10** passed. | **PASS** |
| 9 | **Mandatory / Optional / Conditional Classification** | Requirements classified into `Mandatory`, `Optional`, `Conditional`. | Live 6-page RFP classified 8 requirements as `5 Mandatory`, `1 Optional`, `2 Conditional`. | **PASS** |
| 10 | **Evidence Quotes & Page References** | Every requirement includes `page_number >= 1` and verbatim quote. | **8 / 8** extracted `supporting_quote` strings matched verbatim against original PDF pages (`p.1`–`p.6`); `RequirementDrawer` displayed exact Page number & quote in browser. | **PASS** |
| 11 | **Company Eligibility & Missing Document Detection** | Evaluates `PASS` / `FAIL` / `NEEDS_VERIFICATION` and missing docs. | Browser & API returned Readiness Score `30/100` (`NOT_READY`), `2 PASS / 0 FAIL / 6 NEEDS_VERIFICATION`, `ISO 9001 Certificate` (`PRESENT`), and 6 missing submission docs (`MISSING`). | **PASS** |
| 12 | **Tender AI Assistant Source Citations** | `/chat` returns grounded answer with page citations. | **API (`task-584`):** `200 OK` with `Page 1` & `Page 2` verbatim citations. **Browser:** Blocked by upstream Gemini `429` rate limit during concurrent burst (`"AI service rate limit exceeded. Please try again shortly."`). | **PARTIAL** (API **PASS**; Browser **BLOCKED** by transient 429) |
| 13 | **CSV & PDF Report Downloads** | CSV matrix and PyMuPDF Bid Readiness PDF download cleanly. | Browser downloaded `Compliance_Matrix_sample_gov_tender.csv` (`1.7 kB`) and `Bid_Readiness_sample_gov_tender.pdf` with zero errors; API verified `10,698` bytes valid `%PDF-`. | **PASS** |
| 14 | **Responsive UI, Loading & Error States** | Clean desktop (`1280x800`) & mobile (`375x812`) rendering, clear states. | Desktop `/`, `/company`, loading/error states, and zero page-level horizontal overflow passed. **Minor UI defects:** `375px` mobile navbar `"Company"` text slightly touches theme moon icon; `Actions` column clips slightly inside `1280px` Compliance Matrix (`min-w-[880px]`). | **PASS** (with 2 minor layout notes) |

---

## 2. Bugs Discovered & Fixes Already Applied (Prior to This Run)

- **Gemini 503/504 Upstream Spikes:** Previously caused `502 Bad Gateway`; fixed by adding `HttpOptions(timeout=30_000)` and automatic failover from `gemini-3.5-flash` to `gemini-3.5-flash-lite` / `gemini-3.6-flash` (verified live in `task-543.log`).
- **Rate Limit Error Surfacing:** `429 Too Many Requests` now surfaces cleanly in the UI as `"AI service rate limit exceeded. Please try again shortly."` rather than hanging or exposing raw exceptions.

---

## 3. Remaining Limitations

1. **Upstream Gemini Rate Limits (`429`) & Latency (`504`):** Under rapid consecutive requests on the free/preview API tier, `gemini-3.5-flash` can return `429` or `504` before failing over.
2. **PaddleOCR Not Installed on Python 3.13:** Scanned PDFs are detected and flagged with warnings, but OCR text extraction requires Python 3.10–3.12 with `paddlepaddle` and `paddleocr` installed.
3. **Minor UI Spacing:**
   - At `375px` mobile width, the `"Company"` nav link slightly touches the theme toggle icon in `Navbar.tsx`.
   - At `1280px`, `ComplianceMatrix` (`min-w-[880px]`) slightly clips the rightmost `Actions` column inside its scroll container.
4. **Local SQLite & Dev Guest Mode:** Verified with SQLite (`tenderscan.db`) and `ALLOW_DEV_GUEST=true`; PostgreSQL and Firebase Admin token verification require production credentials.

---

## 4. Final Verdict

**Verdict: YES — TenderScan AI is ready for its first controlled real-world demo.**

The complete end-to-end pipeline — PDF upload/validation, page-preserving extraction, chunking, live Gemini structured extraction with failover, **100% (8/8) verbatim quote & page-number grounding**, `Mandatory`/`Optional`/`Conditional` classification, Company Profile eligibility & missing document detection, grounded AI Q&A citations (verified via API), and CSV/PDF report exports — is working and verified. For the cleanest live demo experience, avoid rapid-fire concurrent scans (to prevent hitting Gemini's per-minute `429` quota) and use text-based PDFs (since OCR is not active in the local Python 3.13 environment).

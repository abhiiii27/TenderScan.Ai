import fitz  # PyMuPDF
from app.models.db_models import EligibilityCheck, RequirementRecord, TenderDocument


def generate_bid_readiness_pdf(
    tender: TenderDocument,
    requirements: list[RequirementRecord],
    eligibility: EligibilityCheck | None = None,
) -> bytes:
    """
    Generate a clean, multi-page Bid Readiness & Compliance Matrix PDF report using PyMuPDF.
    """
    doc = fitz.open()
    page = doc.new_page(width=595, height=842)  # A4
    y = 48

    def _new_page_if_needed(needed: float = 80):
        nonlocal page, y
        if y + needed > 790:
            page = doc.new_page(width=595, height=842)
            y = 48

    def _write_line(text: str, fontsize: float = 10, bold: bool = False, color=(0.06, 0.09, 0.16)):
        nonlocal y
        fontname = "helv" if not bold else "hebo"
        rect = fitz.Rect(48, y, 547, 800)
        rc = page.insert_textbox(rect, text, fontsize=fontsize, fontname=fontname, color=color)
        # Estimate lines used
        lines = max(1, len(text) // 78 + text.count("\n") + 1)
        y += max(fontsize * 1.45 * lines, 16)
        if rc < 0:
            _new_page_if_needed(200)

    # Header
    _write_line("TenderScan AI — Bid Readiness & Compliance Report", fontsize=18, bold=True)
    _write_line(f"Document: {tender.filename}  |  Pages: {tender.page_count}  |  OCR Pages: {tender.ocr_pages_count}", fontsize=9, color=(0.4, 0.45, 0.52))
    y += 8

    # Metadata section
    md = tender.metadata_json or {}
    _write_line("1. Tender Key Metadata", fontsize=13, bold=True)
    meta_lines = [
        f"Title: {md.get('tender_title') or tender.filename}",
        f"Issuing Authority: {md.get('issuing_authority') or 'Not specified'}",
        f"EMD Amount: {md.get('emd_amount') or 'Not specified'}",
        f"Minimum Turnover: {md.get('minimum_turnover') or 'Not specified'}",
        f"Experience Required: {md.get('experience_required') or 'Not specified'}",
        f"Submission Deadline: {md.get('submission_deadline') or 'Not specified'}",
    ]
    _write_line("\n".join(meta_lines), fontsize=9.5)
    y += 8

    # Eligibility / Bid Readiness section
    if eligibility:
        _new_page_if_needed(120)
        _write_line("2. Bid Readiness Summary", fontsize=13, bold=True)
        _write_line(
            f"Readiness Score: {eligibility.readiness_score}/100  |  Overall Verdict: {eligibility.overall_verdict}",
            fontsize=11,
            bold=True,
            color=(0.06, 0.45, 0.28) if eligibility.overall_verdict == "READY" else (0.7, 0.35, 0.05),
        )
        if eligibility.summary:
            _write_line(eligibility.summary, fontsize=9.5)

        missing = [d for d in (eligibility.missing_documents_json or []) if d.get("status") == "MISSING"]
        if missing:
            _write_line("Missing Submission Documents:", fontsize=10, bold=True, color=(0.75, 0.15, 0.15))
            for d in missing[:15]:
                _write_line(f" - [MISSING] {d.get('document_name')}", fontsize=9)
        y += 8

    # Requirements Matrix
    _new_page_if_needed(100)
    _write_line(f"3. Extracted Requirements ({len(requirements)} total)", fontsize=13, bold=True)
    for idx, req in enumerate(requirements[:80], start=1):
        _new_page_if_needed(70)
        _write_line(
            f"{idx}. [{req.obligation_type.upper()}] [{req.category}] [Page {req.page_number}] ({req.status.upper()})",
            fontsize=9.5,
            bold=True,
        )
        _write_line(req.requirement[:400], fontsize=9)
        _write_line(f'Evidence: "{req.supporting_quote[:260]}"', fontsize=8.5, color=(0.35, 0.4, 0.48))

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes

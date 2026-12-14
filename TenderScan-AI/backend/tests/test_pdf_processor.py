import fitz
import pytest
from app.services.pdf_processor import chunk_pages, extract_pdf_pages


def _make_pdf(pages_text: list[str]) -> bytes:
    doc = fitz.open()
    for text in pages_text:
        page = doc.new_page()
        if text:
            page.insert_text((72, 72), text)
    data = doc.tobytes()
    doc.close()
    return data


def test_extract_pdf_pages_preserves_page_numbers():
    pdf_bytes = _make_pdf([
        "Page one: Bidder shall submit ISO 9001 certificate and EMD of USD 10,000.",
        "Page two: Minimum annual turnover must be USD 500,000 over last 3 years.",
    ])
    res = extract_pdf_pages(pdf_bytes)
    assert res.page_count == 2
    assert res.pages[0].page_number == 1
    assert "ISO 9001" in res.pages[0].text
    assert res.pages[1].page_number == 2
    assert "500,000" in res.pages[1].text


def test_extract_pdf_flags_scanned_or_empty_pages_when_ocr_unavailable():
    pdf_bytes = _make_pdf(["", "Embedded text page with sufficient characters to skip OCR."])
    res = extract_pdf_pages(pdf_bytes)
    assert res.page_count == 2
    assert res.pages[0].text == ""
    assert any("scanned/empty" in w for w in res.warnings)


def test_extract_pdf_rejects_invalid_bytes():
    with pytest.raises(ValueError, match="Invalid PDF"):
        extract_pdf_pages(b"not a pdf")


def test_chunk_pages_never_drops_pages():
    pdf_bytes = _make_pdf([f"Page {i} " + ("requirement text " * 20) for i in range(1, 8)])
    res = extract_pdf_pages(pdf_bytes)
    chunks = chunk_pages(res.pages, max_chars=900, overlap_pages=1)
    assert len(chunks) > 1
    seen_pages = {p.page_number for chunk in chunks for p in chunk}
    assert seen_pages == {1, 2, 3, 4, 5, 6, 7}

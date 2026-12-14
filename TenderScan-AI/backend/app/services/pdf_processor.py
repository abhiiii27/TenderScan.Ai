import io
import logging
from dataclasses import dataclass, field
import fitz  # PyMuPDF

logger = logging.getLogger(__name__)

MIN_EMBEDDED_TEXT_CHARS = 40


@dataclass
class PageText:
    page_number: int
    text: str
    used_ocr: bool = False


@dataclass
class PdfExtractionResult:
    pages: list[PageText]
    page_count: int
    ocr_pages_count: int
    warnings: list[str] = field(default_factory=list)


_ocr_engine = None
_ocr_unavailable_reason: str | None = None


def _get_paddle_ocr():
    """Lazy-load PaddleOCR if installed in the environment."""
    global _ocr_engine, _ocr_unavailable_reason
    if _ocr_engine is not None:
        return _ocr_engine
    if _ocr_unavailable_reason is not None:
        return None
    try:
        from paddleocr import PaddleOCR

        _ocr_engine = PaddleOCR(use_angle_cls=True, lang="en", show_log=False)
        return _ocr_engine
    except Exception as exc:
        _ocr_unavailable_reason = str(exc)
        logger.warning("PaddleOCR unavailable (%s). Scanned pages will be flagged.", exc)
        return None


def _ocr_page_pixmap(page: fitz.Page) -> str:
    """Render a PDF page to PNG bytes and run PaddleOCR."""
    ocr = _get_paddle_ocr()
    if ocr is None:
        return ""
    pix = page.get_pixmap(dpi=200)
    img_bytes = pix.tobytes("png")
    # PaddleOCR accepts numpy arrays or file paths; decode via PIL/numpy if available
    try:
        import numpy as np
        from PIL import Image

        img = Image.open(io.BytesIO(img_bytes)).convert("RGB")
        result = ocr.ocr(np.array(img), cls=True)
        lines: list[str] = []
        if result:
            for block in result:
                if not block:
                    continue
                for line in block:
                    if line and len(line) >= 2 and line[1]:
                        lines.append(str(line[1][0]))
        return "\n".join(lines).strip()
    except Exception as exc:
        logger.warning("OCR failed on page %s: %s", page.number + 1, exc)
        return ""


def extract_pdf_pages(pdf_bytes: bytes) -> PdfExtractionResult:
    """
    Extract text page-by-page using PyMuPDF, falling back to PaddleOCR on scanned pages.
    Preserves 1-indexed page numbers and never silently drops pages.
    """
    if not pdf_bytes or not pdf_bytes.lstrip().startswith(b"%PDF-"):
        raise ValueError("Invalid PDF file: missing %PDF- header.")

    doc = fitz.open(stream=pdf_bytes, filetype="pdf")
    if doc.page_count == 0:
        doc.close()
        raise ValueError("The uploaded PDF contains 0 pages.")

    pages: list[PageText] = []
    ocr_pages_count = 0
    warnings: list[str] = []
    unreadable_scanned_pages: list[int] = []

    try:
        for idx in range(doc.page_count):
            page = doc[idx]
            page_num = idx + 1
            raw_text = (page.get_text("text") or "").strip()
            used_ocr = False

            if len(raw_text) < MIN_EMBEDDED_TEXT_CHARS:
                ocr_text = _ocr_page_pixmap(page)
                if ocr_text:
                    raw_text = ocr_text
                    used_ocr = True
                    ocr_pages_count += 1
                elif not raw_text:
                    unreadable_scanned_pages.append(page_num)

            pages.append(PageText(page_number=page_num, text=raw_text, used_ocr=used_ocr))
    finally:
        page_count = doc.page_count
        doc.close()

    if unreadable_scanned_pages:
        warnings.append(
            f"Pages {unreadable_scanned_pages[:10]} appear scanned/empty and OCR is unavailable or returned no text."
        )

    return PdfExtractionResult(
        pages=pages,
        page_count=page_count,
        ocr_pages_count=ocr_pages_count,
        warnings=warnings,
    )


def chunk_pages(pages: list[PageText], max_chars: int = 24000, overlap_pages: int = 1) -> list[list[PageText]]:
    """
    Split pages into page-aware chunks so large tender documents are processed
    completely without truncating content.
    """
    if not pages:
        return []

    chunks: list[list[PageText]] = []
    current_chunk: list[PageText] = []
    current_chars = 0

    for page in pages:
        formatted_len = len(page.text) + 24  # account for [PAGE N] marker
        if current_chunk and current_chars + formatted_len > max_chars:
            chunks.append(current_chunk)
            overlap = current_chunk[-overlap_pages:] if overlap_pages > 0 else []
            current_chunk = list(overlap)
            current_chars = sum(len(p.text) + 24 for p in current_chunk)

        current_chunk.append(page)
        current_chars += formatted_len

    if current_chunk:
        chunks.append(current_chunk)

    return chunks

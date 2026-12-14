import time
import uuid
from collections import defaultdict
from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.models.db_models import EligibilityCheck, RequirementRecord, TenderDocument
from app.schemas.tender import (
    ChatRequest,
    ChatResponse,
    RequirementOut,
    RequirementUpdate,
    TenderAnalysisResponse,
    TenderMetadata,
    TenderSummaryItem,
)
from app.services.gemini_service import (
    GeminiAPIError,
    GeminiAuthError,
    GeminiNotConfiguredError,
    GeminiRateLimitError,
    GeminiUnavailableError,
    analyze_tender_pages,
    answer_tender_question,
)
from app.services.pdf_processor import PageText, extract_pdf_pages
from app.services.report_service import generate_bid_readiness_pdf

router = APIRouter(prefix="/tenders", tags=["tenders"])

_rate_buckets: dict[str, list[float]] = defaultdict(list)


def _enforce_rate_limit(user_id: str, max_requests: int = 20, window_seconds: int = 60) -> None:
    now = time.time()
    timestamps = [t for t in _rate_buckets[user_id] if now - t < window_seconds]
    if len(timestamps) >= max_requests:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Rate limit exceeded. Please wait before submitting more AI requests.",
        )
    timestamps.append(now)
    _rate_buckets[user_id] = timestamps


def _to_requirement_out(rec: RequirementRecord) -> RequirementOut:
    return RequirementOut(
        id=rec.id,
        requirement=rec.requirement,
        category=rec.category,  # type: ignore[arg-type]
        obligation_type=rec.obligation_type,  # type: ignore[arg-type]
        priority=rec.priority,  # type: ignore[arg-type]
        status=rec.status,  # type: ignore[arg-type]
        page_number=rec.page_number,
        keyword=rec.keyword,
        supporting_quote=rec.supporting_quote,
        reasoning=rec.reasoning,
        notes=rec.notes,
    )


def _get_owned_tender(tender_id: str, user: AuthenticatedUser, db: Session) -> TenderDocument:
    tender = (
        db.query(TenderDocument)
        .filter(TenderDocument.id == tender_id, TenderDocument.user_id == user.uid)
        .first()
    )
    if not tender:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tender document not found.")
    return tender


@router.post("/analyze", response_model=TenderAnalysisResponse, status_code=status.HTTP_201_CREATED)
async def analyze_tender(
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    if not file.filename or not file.filename.lower().endswith(".pdf"):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only PDF files are supported.")

    pdf_bytes = await file.read()
    max_bytes = settings.max_upload_mb * 1024 * 1024
    if len(pdf_bytes) > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum allowed size of {settings.max_upload_mb} MB.",
        )

    try:
        extraction = extract_pdf_pages(pdf_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    _enforce_rate_limit(user.uid, max_requests=10, window_seconds=60)

    try:
        reqs, metadata, risks, required_docs = analyze_tender_pages(
            extraction.pages,
            file.filename,
            settings,
        )
    except GeminiNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GeminiAuthError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except GeminiRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except GeminiUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GeminiAPIError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI analysis failed unexpectedly. Please try again.",
        ) from exc

    tender_id = f"tnd-{uuid.uuid4().hex[:12]}"
    tender = TenderDocument(
        id=tender_id,
        user_id=user.uid,
        filename=file.filename,
        page_count=extraction.page_count,
        ocr_pages_count=extraction.ocr_pages_count,
        extracted_pages_json=[
            {"page_number": p.page_number, "text": p.text, "used_ocr": p.used_ocr}
            for p in extraction.pages
        ],
        metadata_json=metadata.model_dump(),
        risks_json=[r.model_dump() for r in risks],
        required_documents_json=required_docs,
    )
    db.add(tender)

    req_records: list[RequirementRecord] = []
    for item in reqs:
        rec = RequirementRecord(
            id=f"req-{uuid.uuid4().hex[:12]}",
            tender_id=tender_id,
            requirement=item.requirement,
            category=item.category,
            obligation_type=item.obligation_type,
            priority=item.priority,
            status="pending",
            page_number=item.page_number,
            keyword=item.keyword,
            supporting_quote=item.supporting_quote,
            reasoning=item.reasoning,
        )
        db.add(rec)
        req_records.append(rec)

    db.commit()
    db.refresh(tender)

    return TenderAnalysisResponse(
        id=tender.id,
        filename=tender.filename,
        page_count=tender.page_count,
        ocr_pages_count=tender.ocr_pages_count,
        warnings=extraction.warnings,
        metadata=metadata,
        risks=risks,
        required_documents=required_docs,
        requirements=[_to_requirement_out(r) for r in req_records],
        created_at=tender.created_at,
    )


@router.get("", response_model=list[TenderSummaryItem])
def list_tenders(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tenders = (
        db.query(TenderDocument)
        .filter(TenderDocument.user_id == user.uid)
        .order_by(TenderDocument.created_at.desc())
        .limit(50)
        .all()
    )
    return [
        TenderSummaryItem(
            id=t.id,
            filename=t.filename,
            page_count=t.page_count,
            total_requirements=len(t.requirements),
            created_at=t.created_at,
        )
        for t in tenders
    ]


@router.get("/{tender_id}", response_model=TenderAnalysisResponse)
def get_tender(
    tender_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tender = _get_owned_tender(tender_id, user, db)
    return TenderAnalysisResponse(
        id=tender.id,
        filename=tender.filename,
        page_count=tender.page_count,
        ocr_pages_count=tender.ocr_pages_count,
        warnings=[],
        metadata=TenderMetadata.model_validate(tender.metadata_json or {}),
        risks=tender.risks_json or [],
        required_documents=tender.required_documents_json or [],
        requirements=[_to_requirement_out(r) for r in tender.requirements],
        created_at=tender.created_at,
    )


@router.patch("/{tender_id}/requirements/{req_id}", response_model=RequirementOut)
def update_requirement(
    tender_id: str,
    req_id: str,
    payload: RequirementUpdate,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _get_owned_tender(tender_id, user, db)
    rec = (
        db.query(RequirementRecord)
        .filter(RequirementRecord.id == req_id, RequirementRecord.tender_id == tender_id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requirement not found.")

    for field_name, value in payload.model_dump(exclude_unset=True).items():
        setattr(rec, field_name, value)

    db.commit()
    db.refresh(rec)
    return _to_requirement_out(rec)


@router.delete("/{tender_id}/requirements/{req_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_requirement(
    tender_id: str,
    req_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _get_owned_tender(tender_id, user, db)
    rec = (
        db.query(RequirementRecord)
        .filter(RequirementRecord.id == req_id, RequirementRecord.tender_id == tender_id)
        .first()
    )
    if not rec:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requirement not found.")
    db.delete(rec)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{tender_id}/chat", response_model=ChatResponse)
def chat_with_tender(
    tender_id: str,
    payload: ChatRequest,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    tender = _get_owned_tender(tender_id, user, db)
    pages = [
        PageText(
            page_number=p["page_number"],
            text=p["text"],
            used_ocr=p.get("used_ocr", False),
        )
        for p in (tender.extracted_pages_json or [])
    ]
    _enforce_rate_limit(user.uid, max_requests=20, window_seconds=60)
    try:
        return answer_tender_question(pages, payload.question, tender.filename, settings)
    except GeminiNotConfiguredError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GeminiAuthError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except GeminiRateLimitError as exc:
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail=str(exc)) from exc
    except GeminiUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except GeminiAPIError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc


@router.get("/{tender_id}/report/pdf")
def export_readiness_pdf(
    tender_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tender = _get_owned_tender(tender_id, user, db)
    latest_elig = (
        db.query(EligibilityCheck)
        .filter(EligibilityCheck.tender_id == tender_id, EligibilityCheck.user_id == user.uid)
        .order_by(EligibilityCheck.created_at.desc())
        .first()
    )
    pdf_bytes = generate_bid_readiness_pdf(tender, tender.requirements, latest_elig)
    safe_name = tender.filename.rsplit(".", 1)[0].replace(" ", "_")
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="Bid_Readiness_{safe_name}.pdf"'},
    )

import uuid
from fastapi import APIRouter, Depends, File, Form, HTTPException, Response, UploadFile, status
from sqlalchemy.orm import Session
from app.core.auth import AuthenticatedUser, get_current_user
from app.core.config import Settings, get_settings
from app.core.database import get_db
from app.models.db_models import CompanyDocument, CompanyProfile, EligibilityCheck, TenderDocument
from app.schemas.company import (
    BidReadinessReport,
    CompanyDocumentOut,
    CompanyProfileIn,
    CompanyProfileOut,
)
from app.services.eligibility_service import evaluate_tender_eligibility
from app.services.pdf_processor import extract_pdf_pages

router = APIRouter(tags=["company-and-eligibility"])


def _to_profile_out(profile: CompanyProfile) -> CompanyProfileOut:
    return CompanyProfileOut(
        id=profile.id,
        company_name=profile.company_name,
        registration_number=profile.registration_number,
        years_in_operation=profile.years_in_operation,
        annual_turnover_usd=profile.annual_turnover_usd,
        certifications=profile.certifications or [],
        capabilities_summary=profile.capabilities_summary or "",
        past_projects_summary=profile.past_projects_summary or "",
        documents=[
            CompanyDocumentOut(
                id=d.id,
                doc_type=d.doc_type,
                filename=d.filename,
                summary_text=d.summary_text,
                verified=d.verified,
                uploaded_at=d.uploaded_at,
            )
            for d in (profile.documents or [])
        ],
        updated_at=profile.updated_at,
    )


@router.get("/company/profile", response_model=CompanyProfileOut | None)
def get_company_profile(
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(CompanyProfile).filter(CompanyProfile.user_id == user.uid).first()
    if not profile:
        return None
    return _to_profile_out(profile)


@router.put("/company/profile", response_model=CompanyProfileOut)
def upsert_company_profile(
    payload: CompanyProfileIn,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(CompanyProfile).filter(CompanyProfile.user_id == user.uid).first()
    if not profile:
        profile = CompanyProfile(
            id=f"cmp-{uuid.uuid4().hex[:12]}",
            user_id=user.uid,
            **payload.model_dump(),
        )
        db.add(profile)
    else:
        for field_name, value in payload.model_dump().items():
            setattr(profile, field_name, value)

    db.commit()
    db.refresh(profile)
    return _to_profile_out(profile)


@router.post("/company/documents", response_model=CompanyDocumentOut, status_code=status.HTTP_201_CREATED)
async def upload_company_document(
    doc_type: str = Form(..., min_length=2, max_length=128),
    summary_text: str = Form(default=""),
    file: UploadFile = File(...),
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(CompanyProfile).filter(CompanyProfile.user_id == user.uid).first()
    if not profile:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please save your Company Profile before uploading documents.",
        )

    raw_bytes = await file.read()
    extracted_summary = summary_text.strip()
    if file.filename and file.filename.lower().endswith(".pdf") and not extracted_summary:
        try:
            ext = extract_pdf_pages(raw_bytes)
            extracted_summary = "\n".join(p.text for p in ext.pages[:3])[:2000]
        except Exception:
            extracted_summary = ""

    doc = CompanyDocument(
        id=f"cdoc-{uuid.uuid4().hex[:12]}",
        company_id=profile.id,
        doc_type=doc_type.strip(),
        filename=file.filename or "document",
        summary_text=extracted_summary,
        verified=True,
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return CompanyDocumentOut(
        id=doc.id,
        doc_type=doc.doc_type,
        filename=doc.filename,
        summary_text=doc.summary_text,
        verified=doc.verified,
        uploaded_at=doc.uploaded_at,
    )


@router.delete("/company/documents/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_company_document(
    doc_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    profile = db.query(CompanyProfile).filter(CompanyProfile.user_id == user.uid).first()
    if not profile:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Company profile not found.")
    doc = (
        db.query(CompanyDocument)
        .filter(CompanyDocument.id == doc_id, CompanyDocument.company_id == profile.id)
        .first()
    )
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    db.delete(doc)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/tenders/{tender_id}/eligibility", response_model=BidReadinessReport)
def run_eligibility_check(
    tender_id: str,
    user: AuthenticatedUser = Depends(get_current_user),
    db: Session = Depends(get_db),
    settings: Settings = Depends(get_settings),
):
    tender = (
        db.query(TenderDocument)
        .filter(TenderDocument.id == tender_id, TenderDocument.user_id == user.uid)
        .first()
    )
    if not tender:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tender not found.")

    company = db.query(CompanyProfile).filter(CompanyProfile.user_id == user.uid).first()
    if not company:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Company Profile is required to run an eligibility check.",
        )

    items, missing_docs, readiness_score, overall_verdict, summary = evaluate_tender_eligibility(
        tender, tender.requirements, company, settings
    )

    check = EligibilityCheck(
        id=f"elig-{uuid.uuid4().hex[:12]}",
        tender_id=tender.id,
        user_id=user.uid,
        readiness_score=readiness_score,
        overall_verdict=overall_verdict,
        results_json=[i.model_dump() for i in items],
        missing_documents_json=[m.model_dump() for m in missing_docs],
        summary=summary,
    )
    db.add(check)
    db.commit()
    db.refresh(check)

    return BidReadinessReport(
        id=check.id,
        tender_id=tender.id,
        tender_filename=tender.filename,
        readiness_score=readiness_score,
        overall_verdict=overall_verdict,  # type: ignore[arg-type]
        pass_count=sum(1 for i in items if i.verdict == "PASS"),
        fail_count=sum(1 for i in items if i.verdict == "FAIL"),
        needs_verification_count=sum(1 for i in items if i.verdict == "NEEDS_VERIFICATION"),
        items=items,
        missing_documents=missing_docs,
        summary=summary,
        created_at=check.created_at,
    )

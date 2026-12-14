from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

EligibilityVerdict = Literal["PASS", "FAIL", "NEEDS_VERIFICATION"]
ReadinessVerdict = Literal["READY", "CONDITIONAL", "NOT_READY"]


class CompanyProfileIn(BaseModel):
    company_name: str = Field(min_length=2, max_length=256)
    registration_number: str | None = None
    years_in_operation: int = Field(ge=0, le=200, default=0)
    annual_turnover_usd: int = Field(ge=0, default=0)
    certifications: list[str] = Field(default_factory=list)
    capabilities_summary: str = ""
    past_projects_summary: str = ""


class CompanyDocumentOut(BaseModel):
    id: str
    doc_type: str
    filename: str
    summary_text: str
    verified: bool
    uploaded_at: datetime


class CompanyProfileOut(CompanyProfileIn):
    id: str
    documents: list[CompanyDocumentOut] = Field(default_factory=list)
    updated_at: datetime


class EligibilityItem(BaseModel):
    requirement_id: str
    requirement: str
    category: str
    obligation_type: str
    page_number: int
    verdict: EligibilityVerdict
    evidence: str
    gap: str = ""


class MissingDocumentItem(BaseModel):
    document_name: str
    status: Literal["PRESENT", "MISSING", "NEEDS_VERIFICATION"]
    matched_company_doc: str | None = None


class BidReadinessReport(BaseModel):
    id: str
    tender_id: str
    tender_filename: str
    readiness_score: int = Field(ge=0, le=100)
    overall_verdict: ReadinessVerdict
    pass_count: int
    fail_count: int
    needs_verification_count: int
    items: list[EligibilityItem] = Field(default_factory=list)
    missing_documents: list[MissingDocumentItem] = Field(default_factory=list)
    summary: str
    created_at: datetime

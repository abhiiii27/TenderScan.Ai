from datetime import datetime
from typing import Literal
from pydantic import BaseModel, Field

CategoryType = Literal["Technical", "Financial", "Legal", "Eligibility", "Administrative", "Other"]
ObligationType = Literal["Mandatory", "Optional", "Conditional"]
PriorityType = Literal["High", "Medium", "Low"]
StatusType = Literal["pending", "compliant", "exception", "clarify"]


class TenderMetadata(BaseModel):
    tender_title: str = Field(default="Untitled Tender")
    issuing_authority: str | None = None
    emd_amount: str | None = None
    minimum_turnover: str | None = None
    experience_required: str | None = None
    submission_deadline: str | None = None
    validity_period: str | None = None


class RiskItem(BaseModel):
    title: str
    severity: PriorityType
    page_number: int = Field(ge=1)
    supporting_quote: str = Field(min_length=1)
    mitigation: str = ""


class ExtractedRequirementLLM(BaseModel):
    requirement: str = Field(min_length=3)
    category: CategoryType
    obligation_type: ObligationType
    priority: PriorityType
    page_number: int = Field(ge=1)
    keyword: str = Field(min_length=1)
    supporting_quote: str = Field(min_length=3)
    reasoning: str = ""


class ChunkExtractionLLM(BaseModel):
    requirements: list[ExtractedRequirementLLM] = Field(default_factory=list)
    risks: list[RiskItem] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    metadata: TenderMetadata | None = None


class RequirementOut(BaseModel):
    id: str
    requirement: str
    category: CategoryType
    obligation_type: ObligationType
    priority: PriorityType
    status: StatusType
    page_number: int
    keyword: str
    supporting_quote: str
    reasoning: str | None = None
    notes: str | None = None


class RequirementUpdate(BaseModel):
    status: StatusType | None = None
    category: CategoryType | None = None
    obligation_type: ObligationType | None = None
    priority: PriorityType | None = None
    requirement: str | None = None
    notes: str | None = None


class TenderAnalysisResponse(BaseModel):
    id: str
    filename: str
    page_count: int
    ocr_pages_count: int
    warnings: list[str] = Field(default_factory=list)
    metadata: TenderMetadata
    risks: list[RiskItem] = Field(default_factory=list)
    required_documents: list[str] = Field(default_factory=list)
    requirements: list[RequirementOut] = Field(default_factory=list)
    created_at: datetime


class TenderSummaryItem(BaseModel):
    id: str
    filename: str
    page_count: int
    total_requirements: int
    created_at: datetime


class ChatRequest(BaseModel):
    question: str = Field(min_length=2, max_length=2000)


class CitationItem(BaseModel):
    page_number: int
    quote: str


class ChatResponse(BaseModel):
    answer: str
    citations: list[CitationItem] = Field(default_factory=list)

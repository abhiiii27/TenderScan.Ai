from datetime import datetime, timezone
from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import relationship
from app.core.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class TenderDocument(Base):
    __tablename__ = "tender_documents"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(128), index=True, nullable=False)
    filename = Column(String(256), nullable=False)
    page_count = Column(Integer, default=0, nullable=False)
    ocr_pages_count = Column(Integer, default=0, nullable=False)
    extracted_pages_json = Column(JSON, default=list, nullable=False)
    metadata_json = Column(JSON, default=dict, nullable=False)
    risks_json = Column(JSON, default=list, nullable=False)
    required_documents_json = Column(JSON, default=list, nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    requirements = relationship(
        "RequirementRecord",
        back_populates="tender",
        cascade="all, delete-orphan",
    )
    eligibility_checks = relationship(
        "EligibilityCheck",
        back_populates="tender",
        cascade="all, delete-orphan",
    )


class RequirementRecord(Base):
    __tablename__ = "requirements"

    id = Column(String(64), primary_key=True, index=True)
    tender_id = Column(String(64), ForeignKey("tender_documents.id", ondelete="CASCADE"), index=True, nullable=False)
    requirement = Column(Text, nullable=False)
    category = Column(String(32), nullable=False)  # Technical, Financial, Legal, Eligibility, Administrative, Other
    obligation_type = Column(String(32), nullable=False)  # Mandatory, Optional, Conditional
    priority = Column(String(16), nullable=False)  # High, Medium, Low
    status = Column(String(24), default="pending", nullable=False)  # pending, compliant, exception, clarify
    page_number = Column(Integer, nullable=False)
    keyword = Column(String(64), nullable=False)
    supporting_quote = Column(Text, nullable=False)
    reasoning = Column(Text, nullable=True)
    notes = Column(Text, nullable=True)

    tender = relationship("TenderDocument", back_populates="requirements")


class CompanyProfile(Base):
    __tablename__ = "company_profiles"

    id = Column(String(64), primary_key=True, index=True)
    user_id = Column(String(128), unique=True, index=True, nullable=False)
    company_name = Column(String(256), nullable=False)
    registration_number = Column(String(128), nullable=True)
    years_in_operation = Column(Integer, default=0, nullable=False)
    annual_turnover_usd = Column(Integer, default=0, nullable=False)
    certifications = Column(JSON, default=list, nullable=False)
    capabilities_summary = Column(Text, default="", nullable=False)
    past_projects_summary = Column(Text, default="", nullable=False)
    updated_at = Column(DateTime(timezone=True), default=_utcnow, onupdate=_utcnow, nullable=False)

    documents = relationship(
        "CompanyDocument",
        back_populates="company",
        cascade="all, delete-orphan",
    )


class CompanyDocument(Base):
    __tablename__ = "company_documents"

    id = Column(String(64), primary_key=True, index=True)
    company_id = Column(String(64), ForeignKey("company_profiles.id", ondelete="CASCADE"), index=True, nullable=False)
    doc_type = Column(String(128), nullable=False)  # e.g., ISO 9001, Tax Clearance, Audited Financials
    filename = Column(String(256), nullable=False)
    summary_text = Column(Text, default="", nullable=False)
    verified = Column(Boolean, default=True, nullable=False)
    uploaded_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    company = relationship("CompanyProfile", back_populates="documents")


class EligibilityCheck(Base):
    __tablename__ = "eligibility_checks"

    id = Column(String(64), primary_key=True, index=True)
    tender_id = Column(String(64), ForeignKey("tender_documents.id", ondelete="CASCADE"), index=True, nullable=False)
    user_id = Column(String(128), index=True, nullable=False)
    readiness_score = Column(Integer, default=0, nullable=False)
    overall_verdict = Column(String(32), nullable=False)  # READY, CONDITIONAL, NOT_READY
    results_json = Column(JSON, default=list, nullable=False)
    missing_documents_json = Column(JSON, default=list, nullable=False)
    summary = Column(Text, default="", nullable=False)
    created_at = Column(DateTime(timezone=True), default=_utcnow, nullable=False)

    tender = relationship("TenderDocument", back_populates="eligibility_checks")

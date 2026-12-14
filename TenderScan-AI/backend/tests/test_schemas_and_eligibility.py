from app.core.config import Settings
from app.models.db_models import CompanyDocument, CompanyProfile, RequirementRecord, TenderDocument
from app.schemas.tender import ChunkExtractionLLM
from app.services.eligibility_service import evaluate_tender_eligibility


def test_pydantic_validates_chunk_extraction():
    payload = """
    {
      "requirements": [
        {
          "requirement": "Bidder must hold valid ISO 9001 certification.",
          "category": "Eligibility",
          "obligation_type": "Mandatory",
          "priority": "High",
          "page_number": 3,
          "keyword": "must",
          "supporting_quote": "Bidder must hold valid ISO 9001 certification.",
          "reasoning": "Mandatory quality certification."
        }
      ],
      "risks": [],
      "required_documents": ["ISO 9001 Certificate", "Tax Clearance"],
      "metadata": {
        "tender_title": "Municipal IT Upgrade",
        "emd_amount": "$10,000"
      }
    }
    """
    parsed = ChunkExtractionLLM.model_validate_json(payload)
    assert len(parsed.requirements) == 1
    assert parsed.requirements[0].obligation_type == "Mandatory"
    assert parsed.metadata is not None
    assert parsed.metadata.emd_amount == "$10,000"


def test_eligibility_checks_certifications_and_missing_documents():
    tender = TenderDocument(
        id="tnd-1",
        user_id="u1",
        filename="tender.pdf",
        page_count=5,
        ocr_pages_count=0,
        extracted_pages_json=[],
        metadata_json={},
        risks_json=[],
        required_documents_json=["ISO 9001 Certificate", "Audited Financial Statements"],
    )
    reqs = [
        RequirementRecord(
            id="r1",
            tender_id="tnd-1",
            requirement="Bidder must hold ISO 9001 certification.",
            category="Eligibility",
            obligation_type="Mandatory",
            priority="High",
            status="pending",
            page_number=1,
            keyword="must",
            supporting_quote="Bidder must hold ISO 9001 certification.",
        ),
        RequirementRecord(
            id="r2",
            tender_id="tnd-1",
            requirement="Bidder must have 10 years of experience in cloud hosting.",
            category="Eligibility",
            obligation_type="Mandatory",
            priority="High",
            status="pending",
            page_number=2,
            keyword="must",
            supporting_quote="Bidder must have 10 years of experience.",
        ),
    ]
    company = CompanyProfile(
        id="cmp-1",
        user_id="u1",
        company_name="Acme GovTech",
        years_in_operation=6,
        annual_turnover_usd=2_000_000,
        certifications=["ISO 9001"],
        capabilities_summary="Cloud infrastructure and cybersecurity",
        past_projects_summary="City portal modernization",
        documents=[
            CompanyDocument(
                id="cd-1",
                company_id="cmp-1",
                doc_type="ISO 9001 Certificate",
                filename="iso9001.pdf",
                summary_text="Valid ISO 9001:2015",
            )
        ],
    )
    settings = Settings(gemini_api_key="")
    items, missing_docs, score, verdict, _ = evaluate_tender_eligibility(tender, reqs, company, settings)

    assert items[0].verdict == "PASS"
    assert items[1].verdict == "FAIL"
    assert missing_docs[0].status == "PRESENT"
    assert missing_docs[1].status == "MISSING"
    assert 0 <= score <= 100
    assert verdict in {"READY", "CONDITIONAL", "NOT_READY"}

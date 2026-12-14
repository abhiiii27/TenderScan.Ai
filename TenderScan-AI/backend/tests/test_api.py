import fitz
from fastapi.testclient import TestClient
from app.core.database import init_db
from app.main import app
from app.schemas.tender import ExtractedRequirementLLM, RiskItem, TenderMetadata

init_db()
client = TestClient(app)


def _sample_pdf_bytes() -> bytes:
    doc = fitz.open()
    page = doc.new_page()
    page.insert_text(
        (72, 72),
        "Tender Notice: Bidder shall provide ISO 9001 certificate and EMD of $5,000 by 2026-12-31.",
    )
    data = doc.tobytes()
    doc.close()
    return data


def test_health_endpoint():
    resp = client.get("/api/v1/health")
    assert resp.status_code == 200
    assert resp.json()["status"] == "ok"


def test_analyze_rejects_non_pdf():
    resp = client.post(
        "/api/v1/tenders/analyze",
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert resp.status_code == 400


def test_end_to_end_tender_company_eligibility_and_pdf_export(monkeypatch):
    def fake_analyze(pages, filename, settings):
        return (
            [
                ExtractedRequirementLLM(
                    requirement="Bidder shall provide ISO 9001 certificate.",
                    category="Eligibility",
                    obligation_type="Mandatory",
                    priority="High",
                    page_number=1,
                    keyword="shall",
                    supporting_quote="Bidder shall provide ISO 9001 certificate.",
                    reasoning="Mandatory quality standard.",
                )
            ],
            TenderMetadata(tender_title="City Cloud Tender", emd_amount="$5,000"),
            [
                RiskItem(
                    title="Strict EMD Requirement",
                    severity="Medium",
                    page_number=1,
                    supporting_quote="EMD of $5,000",
                    mitigation="Prepare bank guarantee early.",
                )
            ],
            ["ISO 9001 Certificate"],
        )

    monkeypatch.setattr("app.api.tenders.analyze_tender_pages", fake_analyze)

    # 1. Analyze tender PDF
    resp = client.post(
        "/api/v1/tenders/analyze",
        files={"file": ("city_cloud.pdf", _sample_pdf_bytes(), "application/pdf")},
    )
    assert resp.status_code == 201
    data = resp.json()
    tender_id = data["id"]
    req_id = data["requirements"][0]["id"]
    assert data["metadata"]["emd_amount"] == "$5,000"

    # 2. Update requirement status
    patch_resp = client.patch(
        f"/api/v1/tenders/{tender_id}/requirements/{req_id}",
        json={"status": "compliant", "notes": "Attached ISO cert"},
    )
    assert patch_resp.status_code == 200
    assert patch_resp.json()["status"] == "compliant"

    # 3. Save company profile
    prof_resp = client.put(
        "/api/v1/company/profile",
        json={
            "company_name": "Acme Tech",
            "years_in_operation": 8,
            "annual_turnover_usd": 1500000,
            "certifications": ["ISO 9001"],
            "capabilities_summary": "Cloud infrastructure",
        },
    )
    assert prof_resp.status_code == 200

    # 4. Run eligibility check
    elig_resp = client.post(f"/api/v1/tenders/{tender_id}/eligibility")
    assert elig_resp.status_code == 200
    assert elig_resp.json()["pass_count"] == 1

    # 5. Export PDF report
    pdf_resp = client.get(f"/api/v1/tenders/{tender_id}/report/pdf")
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")


def test_gemini_fallback_on_503(monkeypatch):
    from google.genai.errors import APIError
    from app.services.gemini_service import _generate_with_retry
    from app.schemas.tender import ChunkExtractionLLM

    calls = []

    class FakeModels:
        def generate_content(self, model, contents, config):
            calls.append(model)
            if model == "gemini-3.5-flash":
                raise APIError(503, {"error": {"message": "overloaded"}})
            return type(
                "Resp",
                (),
                {
                    "text": '{"requirements":[],"risks":[],"required_documents":[],"metadata":{"tender_title":"Fallback OK"}}'
                },
            )()

    fake_client = type("Client", (), {"models": FakeModels()})()
    monkeypatch.setattr("app.services.gemini_service.time.sleep", lambda _: None)
    raw = _generate_with_retry(
        fake_client,
        ["gemini-3.5-flash", "gemini-3.5-flash-lite"],
        "prompt",
        ChunkExtractionLLM,
        max_attempts=2,
    )
    assert "Fallback OK" in raw
    assert calls == ["gemini-3.5-flash", "gemini-3.5-flash", "gemini-3.5-flash-lite"]

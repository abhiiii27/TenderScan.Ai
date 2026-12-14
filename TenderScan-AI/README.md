# TenderScan AI (v2 — Clean Rebuild)

AI-powered **Tender Intelligence & Bid Readiness** SaaS platform.

## Architecture

- **Frontend:** Next.js (App Router), TypeScript, Tailwind CSS, shadcn-style UI primitives, Recharts, Firebase Auth
- **Backend:** Python, FastAPI, Pydantic v2, SQLAlchemy 2.0 (PostgreSQL + SQLite local fallback)
- **AI & PDF Pipeline:** Google Gemini (`google-genai` SDK), PyMuPDF (`fitz`) text extraction, PaddleOCR fallback for scanned pages, page-aware chunking

## Quick Start

### 1. Environment Variables
Copy `TenderScan-AI/.env.example` to `TenderScan-AI/.env` (and `TenderScan-AI/frontend/.env.local` for `NEXT_PUBLIC_*` variables) and configure `GEMINI_API_KEY`.

### 2. Run Backend (FastAPI)
```bash
cd TenderScan-AI/backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 3. Run Frontend (Next.js)
```bash
cd TenderScan-AI/frontend
npm run dev
```

### 4. Run Backend Tests
```bash
cd TenderScan-AI/backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

*TenderScan.ai · Designed & Developed by Abhii*

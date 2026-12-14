<h1 align="center">TenderScan.ai</h1>

<p align="center">
  AI-powered Tender Intelligence &amp; Compliance Matrix platform. Extract requirements, assess compliance, and prepare your bid with confidence.
</p>

<p align="center">
  <a href="https://github.com/abhiiii27/TenderScan.Ai">
    <img alt="GitHub" src="https://img.shields.io/badge/GitHub-abhiiii27/TenderScan.Ai-blue?logo=github">
  </a>
  <img alt="Language" src="https://img.shields.io/badge/Language-TypeScript%20%7C%20Python-3178c6?logo=typescript">
  <img alt="Deploy" src="https://img.shields.io/badge/Deploy-Vercel-000000?logo=vercel">
</p>

---

## 📋 Overview

**TenderScan.ai** streamlines procurement analysis by automatically extracting and categorizing requirements from complex tender PDFs, surfacing page-level evidence, and enabling fast compliance tracking and CSV/PDF reporting.

### Key Capabilities
- **PDF Requirement Extraction** — Client-side (`pdfjs-dist`) and server-side (`PyMuPDF`) page-preserving text extraction.
- **Smart Categorization** — Organizes requirements into Technical, Financial, Legal, and Other workstreams with priority and reasoning.
- **Compliance Matrix & Analytics** — Interactive filtering, status tracking (`pending`, `compliant`, `exception`, `clarify`), notes, and Recharts visualizations.
- **Secure Backend AI** — Server-side `@google/genai` (`gemini-3.5-flash` with automatic `gemini-3.5-flash-lite` failover) via Vercel Serverless Function (`/api/analyze`) or FastAPI (`TenderScan-AI/`).
- **Export & Persistence** — Export compliance matrices to CSV, plus Firebase Auth/Firestore scan history.

---

## 🛠️ Repository Structure & Tech Stack

This repository contains two editions:

1. **Root App (Vercel-Ready Edition)**
   - **Frontend:** React 19, Vite 6, TypeScript, Tailwind CSS v4, Recharts, `pdfjs-dist`
   - **Serverless API:** Vercel Node.js Function ([api/analyze.ts](api/analyze.ts)) & Express dev server ([server.ts](server.ts))
   - **Auth & History:** Firebase Auth & Cloud Firestore

2. **`TenderScan-AI/` (Full-Stack SaaS Rebuild)**
   - **Frontend:** Next.js 15 (App Router), TypeScript, Tailwind CSS v4
   - **Backend:** Python 3.13, FastAPI, Pydantic v2, SQLAlchemy (PostgreSQL / SQLite), PyMuPDF, PaddleOCR fallback
   - **Extended Modules:** Company Profile & Document Vault, Eligibility Checker (`PASS` / `FAIL` / `NEEDS_VERIFICATION`), Missing Document Detection, Source-Grounded Tender AI Assistant, and Bid Readiness PDF Report export. See [TenderScan-AI/README.md](TenderScan-AI/README.md).

---

## 📦 Local Setup (Root App)

### Prerequisites
- Node.js v18+
- A Google Gemini API key from [Google AI Studio](https://aistudio.google.com/)

### Steps

1. **Clone the repository**
   ```bash
   git clone https://github.com/abhiiii27/TenderScan.Ai.git
   cd TenderScan.Ai
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Configure Environment Variables**
   Create `.env` (see [.env.example](.env.example)) and set your server-side Gemini key:
   ```env
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-3.5-flash
   ```

4. **Run the development server**
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000`.

---

## ▲ Deploy to Vercel

1. Import **https://github.com/abhiiii27/TenderScan.Ai** in [Vercel](https://vercel.com/new).
2. Vercel automatically uses [vercel.json](vercel.json) (`npm run build` -> `dist/`, with `/api/analyze` serverless routing).
3. Add `GEMINI_API_KEY` in **Project Settings -> Environment Variables** and deploy.

---

## 👨‍💻 Author

**Abhii**
- GitHub: [@abhiiii27](https://github.com/abhiiii27)
- Repository: [TenderScan.Ai](https://github.com/abhiiii27/TenderScan.Ai)

---

<p align="center">
  TenderScan.ai · Designed &amp; Developed by Abhii
</p>

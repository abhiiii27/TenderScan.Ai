# TenderScan AI — Complete Technical Audit Report

**Audit Date:** December 10, 2026  
**Repository:** `https://github.com/DhruvPatil123/TenderScan.Ai`  
**Audit Scope:** Static code & architecture inspection, configuration/security review, and live runtime testing of the local application at `http://localhost:3000`.  
**Audit Constraints:** Read-only audit; no existing source files, dependencies, or environment configurations were modified.

---

## A. Executive Summary

**TenderScan AI** is currently an early-stage **client-heavy MVP / AI Studio prototype** built with React 19, Vite 6, TypeScript, Tailwind CSS v4, Firebase Auth/Firestore, and the `@google/genai` SDK. It allows a user to upload a text-based PDF in the browser, extracts text layers client-side via `pdfjs-dist`, sends up to 45,000 characters to Gemini (`gemini-3-flash-preview`) from the browser, and displays extracted requirements in an interactive Compliance Matrix with charts, search/filtering, status tagging, and CSV export.

### Key Findings
- **Mismatch Between Docs/UI and Implementation:** The `README.md` references Next.js, text pasting, and multi-format uploads; the UI copy mentions Supabase cloud sync and "Gemini 1.5 Flash"; and `package.json` includes unused backend packages (`multer`, `pdf-parse`, `@supabase/supabase-js`). In reality, the app is a Vite + React SPA served by a minimal Express wrapper (`server.ts`) with **only one endpoint (`GET /api/v1/health`)**, **Firebase Firestore** for persistence, and **`gemini-3-flash-preview`** called directly from the browser.
- **Critical Security Blocker (P0):** `vite.config.ts` bundles `process.env.GEMINI_API_KEY` directly into client-side JavaScript, and `src/services/geminiService.ts` executes Gemini API calls in the browser. Any user can extract the API key from the browser bundle or network/request inspection.
- **Live Runtime Status:** The app boots cleanly at `http://localhost:3000` (`tsc --noEmit` passes), and the upload dropzone, PDF validation, guest flow, history drawer, and mobile/desktop layouts render. However, **end-to-end AI analysis could not execute** in the local environment because no `.env` / `.env.local` file with a `GEMINI_API_KEY` is configured.
- **Verdict:** The UI components (`SummaryDashboard.tsx`, compliance table, filter/sort/batch-action UX), TypeScript data model (`src/types.ts`), and `firestore.rules` structure provide a **solid visual and conceptual starting point**, but the **AI pipeline, backend API layer, security model, and document handling must be re-architected** before it is startup-ready.

---

## B. Existing Tech Stack

| Layer | Claimed (README / UI) | Actual Implementation (Verified in Code) | Version (`package.json`) |
| :--- | :--- | :--- | :--- |
| **Frontend Framework** | "Next.js recommended" | React + Vite SPA (`src/main.tsx`, `src/App.tsx`) | `react` `^19.0.1`, `vite` `^6.2.3` |
| **Language** | TypeScript | TypeScript | `typescript` `~5.8.2` |
| **Styling & Motion** | — | Tailwind CSS v4 (`@tailwindcss/vite`), `motion`, `lucide-react`, `clsx`, `tailwind-merge` | `@tailwindcss/vite` `^4.1.14`, `motion` `^12.38.0` |
| **Data Visualization** | — | Recharts (`BarChart`, `PieChart`) | `recharts` `^3.8.1` |
| **Backend Server** | — | Express 4 + `tsx` (serves Vite middleware in dev, `dist/` in prod; only `/api/v1/health`) | `express` `^4.21.2`, `tsx` `^4.21.0` |
| **Server Security (Unused/Partial)** | — | `helmet`, `cors`, `express-rate-limit` (defined, not mounted) | `helmet` `^8.1.0`, `cors` `^2.8.6`, `express-rate-limit` `^8.5.1` |
| **AI SDK & Model** | "Gemini 1.5 Flash" (loading UI) | `@google/genai` using `gemini-3-flash-preview` in browser | `@google/genai` `^1.29.0` |
| **PDF Processing** | "Multiple document format support" | `pdfjs-dist` (client-side PDF text layer only; `pdf-parse` & `multer` installed but unused) | `pdfjs-dist` `^5.7.284` |
| **Auth & Database** | "Supabase cloud database" (UI card) | Firebase Auth (Google Sign-In) + Cloud Firestore (`@supabase/supabase-js` & `supabase_schema.sql` unused) | `firebase` `^12.13.0` |
| **Sanitization** | — | `dompurify` (applied to requirement text rendering) | `dompurify` `^3.4.2` |

---

## C. Repository Architecture

```text
d:\AI\tenderscan ai\
├── .env.example                 # Documents GEMINI_API_KEY, APP_URL, SUPABASE_URL, SUPABASE_ANON_KEY
├── firebase-applet-config.json  # Client Firebase configuration (projectId, appId, authDomain, etc.)
├── firebase-blueprint.json      # JSON schema blueprint for Requirement, AnalysisResult, HistoryItem
├── firestore.rules              # Firestore security rules for users/{userId}/history/{historyId}
├── supabase_schema.sql          # Unused SQL schema for documents & requirements tables with RLS
├── index.html                   # SPA entry HTML (title: "My Google AI Studio App")
├── metadata.json                # AI Studio applet metadata
├── package.json                 # Dependencies & scripts (dev, build, start, preview, clean, lint)
├── tsconfig.json                # TypeScript config (ES2022, noEmit, react-jsx)
├── vite.config.ts               # Vite config; injects GEMINI_API_KEY & SUPABASE_* into client bundle
├── server.ts                    # Express server (port 3000) + Vite middleware + /api/v1/health
└── src/
    ├── main.tsx                 # React StrictMode mount
    ├── index.css                # Tailwind v4 import + Inter/JetBrains Mono theme tokens
    ├── types.ts                 # Category, Status, Requirement, HistoryItem, AnalysisResult types
    ├── App.tsx                  # Monolithic 1,121-line main component (Auth, Upload, Matrix, Drawers)
    ├── components/
    │   └── SummaryDashboard.tsx # Recharts BarChart (category) & PieChart (status breakdown)
    ├── lib/
    │   ├── firebase.ts          # Firebase app, Auth, GoogleAuthProvider, Firestore initialization
    │   └── exportUtils.ts       # Client-side CSV generator & download trigger
    └── services/
        ├── pdfService.ts        # Client-side PDF text extraction via pdfjs-dist + unpkg CDN worker
        └── geminiService.ts     # Client-side Gemini API call with JSON responseSchema
```

### Architecture Observations
- **Monolithic Frontend (`src/App.tsx`):** At 1,121 lines, `App.tsx` mixes authentication, theme state, Firestore listeners, keyboard shortcuts, file upload, compliance table rendering, inline editing/notes, side-panel detail view, history drawer, and loading overlay in a single component.
- **Dormant Backend (`server.ts`):** `server.ts` imports `@google/genai` and defines `apiLimiter`, but neither is used. All business logic, PDF parsing, and AI calls execute in the client browser.
- **Abandoned Dual-DB Artifacts:** `supabase_schema.sql` and `SUPABASE_*` env bindings in `vite.config.ts` remain in the repo, while actual persistence was implemented with Firebase Firestore.

---

## D. Existing Features (Code-Verified)

1. **Authentication Gate & Guest Mode:**
   - Google Sign-In via Firebase `signInWithPopup(auth, googleProvider)` (`src/App.tsx:188-197`).
   - Guest bypass (`Continue as Guest (Skip Login)`) allowing access to the upload UI without login, with a 5-page cap warning and disabled CSV export / history.
2. **PDF Upload & Text Extraction (`src/services/pdfService.ts`):**
   - Validates `file.type === 'application/pdf'` in `handleFileChange`.
   - Extracts embedded text page-by-page using `pdfjs-dist` and an external `unpkg.com` worker script.
3. **AI Requirement Extraction (`src/services/geminiService.ts`):**
   - Sends `[PAGE N]`-prefixed text (truncated to 45,000 characters) to `gemini-3-flash-preview` with structured JSON `responseSchema`.
   - Extracts `requirement`, `category`, `pageNumber`, `keyword`, `status`, `priority`, and `reasoning`.
4. **Compliance Matrix & Analytics (`src/App.tsx`, `src/components/SummaryDashboard.tsx`):**
   - KPI summary cards (Total, Technical, Financial, Legal, Compliant).
   - Recharts BarChart (by category) and Donut PieChart (by status).
   - Search bar, category filter pills, keyword filter pills (`All`, `Shall`, `Must`, `Required`, `Will`), sorting (`page`, `category`, `priority`).
   - Row-level status dropdown (`pending`, `compliant`, `exception`, `clarify`), category/priority dropdowns, notes textarea, row deletion, and batch status updates via checkboxes.
   - Slide-over **Requirement Insight** panel showing requirement text, page number, keyword, AI reasoning, and status buttons.
5. **CSV Export (`src/lib/exportUtils.ts`):**
   - Generates `Compliance_Matrix_<docName>.csv` client-side (blocked for Guest users; `Alt+E` shortcut).
6. **Scan History (`src/App.tsx`, `firestore.rules`):**
   - For signed-in Firebase users, saves scan results to `users/{uid}/history/{historyId}` and listens in real time (`limit(50)`).

---

## E. Application Testing Results

Live testing was performed against `http://localhost:3000` on desktop (`1280x800`) and mobile (`375x812`) viewports.

| Feature | Status | Observed Behavior & Evidence |
| :--- | :--- | :--- |
| **Server Startup & Health** | **Working** | `npm run dev` starts on port `3000`; `http://localhost:3000/` returns `200 OK` (30 requests, 0 failed on initial load). `npm run lint` (`tsc --noEmit`) exits `0`. |
| **Homepage & Auth Screen** | **Working** | Centered card renders `"Welcome to TenderScan.ai"`, `"Sign in with Google"`, `"Continue as Guest (Skip Login)"`, and `"V1.0.0"`. Page `<title>` is `"My Google AI Studio App"`. |
| **Google Sign-In Flow** | **Not Verified (Blocked in Sandbox)** | Clicking `"Sign in with Google"` triggers popup to `firebaseapp.com/__/auth/handler`, which is blocked by the browser test sandbox (`auth/popup-blocked`). **Bug found:** The `auth/popup-blocked` error banner persists onto the main workspace when switching to Guest mode. |
| **Guest Mode & Navigation** | **Working** | `"Continue as Guest"` opens the upload workspace; `"Sign Out"` returns cleanly to the auth screen. No `<footer>` element exists. |
| **Dark Mode Toggle** | **Partially Working** | Toggles `.dark` on `<html>`, styling the History drawer dark, **but leaves main background/cards light while turning the Theme Toggle icon white-on-white (invisible)**. |
| **Document Upload & Validation** | **Working** | Accepts `.pdf` via `<input type="file" accept=".pdf">`. Uploading a `.txt` file displays `"Please select a valid PDF document."`. Uploading a valid synthetic PDF (`sample-tender.pdf`) displays filename/size and enables `"Initialize Deep Scan"`. |
| **Text Paste / Multi-Format Upload** | **Not Implemented** | Only `.pdf` file upload exists (contradicts `README.md`). |
| **PDF Processing (`pdfjs-dist`)** | **Partially Working (Code-Verified)** | Runs client-side via `unpkg.com` worker; no OCR or scanned-PDF handling. |
| **AI Analysis & Extraction** | **Not Working (Missing Key)** | Clicking `"Initialize Deep Scan"` shows `"AI Extraction in Progress..."`, makes **0 network requests**, and fails in `geminiService.ts` with `"API key is missing. Please provide a valid API key."`, showing `"Failed to analyze document. Please check your connection and try again."` in the UI. |
| **Results Matrix, Charts & Insight Drawer** | **Not Verified Live (Code-Verified)** | Could not be triggered live due to missing `GEMINI_API_KEY`. Code inspection reveals dead `"Finalize Scan"` button, unreachable `editingId` text editing, and edits not syncing back to Firestore. |
| **CSV Export** | **Not Verified Live (Code-Verified)** | Blocked when AI scan fails; code shows client-side CSV export works for authenticated users and blocks Guests. |
| **History Drawer** | **Partially Working** | Opens cleanly for Guests showing `"History is Restricted"` + `"Sign In Now"`. Close (`X`) button lacks an accessible label. Firestore history list not verified live without Google Sign-In. |
| **Responsive UI (Mobile `375x812`)** | **Partially Working** | Header and feature cards stack cleanly, **but the H1 `"Turn Tenders into Teamsheets."` overflows horizontally**, clipping `"s."` on the right edge and causing horizontal scroll. |

---

## F. AI Pipeline Analysis

Inspecting `src/services/geminiService.ts` and `src/services/pdfService.ts` reveals the following pipeline:

1. **Client-Side Execution:** `GoogleGenAI` is instantiated in the browser (`src/services/geminiService.ts:5`). There is no backend proxy, queue, or server-side orchestration.
2. **Model Configured:** `gemini-3-flash-preview` (`src/services/geminiService.ts:33`), despite the loading screen text claiming `"Processing large matrix nodes via Gemini 1.5 Flash..."` (`src/App.tsx:1109`).
3. **Prompt Structure:** A single static prompt (`src/services/geminiService.ts:16-29`) instructs Gemini to act as a procurement/compliance analyst, look for modal verbs (`"shall"`, `"must"`, `"required"`, `"will"`, `"mandatory"`), and categorize into `Technical`, `Financial`, `Legal`, or `Other`.
4. **Structured Output:** Uses Gemini `responseMimeType: "application/json"` with a `Type.OBJECT` `responseSchema` defining `requirements[]` (`requirement`, `category`, `pageNumber`, `keyword`, `status`, `priority`, `reasoning`).
5. **Validation & Hallucination Controls:**
   - **None after LLM output:** `JSON.parse(jsonStr)` is trusted directly without Zod/JSON-schema validation or fallback defaults.
   - **No grounding/citation verification:** `pageNumber` is described in the schema as `"Estimated page number"`. There is no exact quote matching, character offset tracking, or PDF highlight link.
6. **Mandatory vs. Optional/Conditional Classification:** **Not implemented.** All extracted items are treated as mandatory requirements; optional or conditional clauses are not distinguished.
7. **Scanned PDFs & OCR:** **Not implemented.** `pdfService.ts` only calls `page.getTextContent()`. Scanned/image-based PDFs return empty strings.
8. **Large Document Support:** **Severely limited.** `fullTextWithPages.substring(0, 45000)` silently truncates documents at 45,000 characters (~10–15 dense pages) with no user warning, no chunking, no map-reduce, and no RAG/vector indexing.

---

## G. UI/UX Evaluation

### Strengths
- **Clean SaaS Visual Aesthetic:** High-contrast typography, generous rounded corners (`rounded-3xl`, `rounded-[32px]`), subtle motion transitions, and clear step-by-step onboarding pills (`1 Upload Tender PDF` -> `2 AI Requirement Scan` -> `3 Export Compliance Matrix`).
- **Thoughtful Matrix Controls:** Search, category tabs, keyword focus chips, multi-select batch status updates, and the slide-over **Requirement Insight** drawer are well-suited for procurement workflows.
- **Visual Analytics:** `SummaryDashboard.tsx` provides immediate category and status distribution charts.

### Weaknesses & Specific Bugs
1. **Broken Dark Mode:** `App.tsx` hardcodes light classes (`bg-[#FBFBFC]`, `bg-white`, `text-[#0F172A]`) on the main container, header, and table while `SummaryDashboard.tsx` and drawers use `dark:` variants. Toggling dark mode makes the theme button icon invisible.
2. **Mobile Horizontal Overflow:** At `375px` width, `text-6xl` on `"Turn Tenders into Teamsheets."` exceeds container width and clips text.
3. **Dead / Unreachable Controls:**
   - `"Finalize Scan"` button in the floating bottom bar (`src/App.tsx:864-867`) has no `onClick` handler.
   - Inline requirement editing (`editingId` at `src/App.tsx:782`) has no trigger calling `setEditingId(req.id)`.
   - `localStorage.getItem('tenderscan_last_result')` is read on mount (`src/App.tsx:123`), but `setItem` is never called anywhere.
4. **Misleading Error & Loading States:**
   - Missing API key surfaces as `"Failed to analyze document. Please check your connection and try again."`
   - Guest >5-page warning (`setError(...)` at `src/App.tsx:230`) does **not** abort `processFile()`, so scanning still runs while displaying an error banner.
   - Residual `auth/popup-blocked` error leaks into the Guest workspace.
   - Progress bar animation (`duration: 15`) is purely cosmetic and decoupled from actual extraction/AI progress.
5. **Accessibility Gaps:** Icon-only buttons (History close `X`, table row edit/delete buttons hidden at `opacity-0` until hover) lack `aria-label` attributes and keyboard focus visibility. `<html lang="en">` title is `"My Google AI Studio App"`.

---

## H. Feature Gap Analysis

Comparison against the 10 core planned features for **TenderScan AI**:

| # | Target Feature | Classification | Current State & Gap |
| :--- | :--- | :--- | :--- |
| 1 | **Smart Tender PDF Upload** | **Partially Implemented** | Client-side PDF upload + `pdfjs-dist` text extraction works for text PDFs. Missing: server-side upload, file size/MIME magic-byte validation, OCR for scanned PDFs, multi-file/DOCX support, and large-PDF chunking. |
| 2 | **AI-Based Tender Requirement Extraction** | **Partially Implemented** | Gemini structured JSON extraction exists in `geminiService.ts`, but runs in the browser, truncates at 45k chars, lacks Zod validation, and has no retry/chunking pipeline. |
| 3 | **Mandatory/Optional/Conditional Requirement Classification** | **Not Implemented** | Schema only extracts `category` (`Technical`, `Financial`, `Legal`, `Other`) and `priority` (`High`, `Medium`, `Low`). No `obligationType` (`Mandatory` / `Optional` / `Conditional`) classification exists. |
| 4 | **Company Profile Management** | **Not Implemented** | No company profile entity, capabilities/certifications store, financial capacity fields, or UI exists. |
| 5 | **Company Eligibility Checker** | **Not Implemented** | No comparison logic between tender requirements and company profile/credentials. |
| 6 | **Missing Document Detection** | **Not Implemented** | No checklist extraction of required bid submission documents (e.g., ISO certs, tax clearance, bid bonds) or gap detection against uploaded company docs. |
| 7 | **Risk and Compliance Analysis** | **Partially Implemented** | Extracts `priority` and brief per-item `reasoning`, plus manual status tracking (`compliant`, `exception`, `clarify`). Missing: overall tender risk score, red-flag clause detection, penalty/liability analysis, and automated compliance gap scoring. |
| 8 | **Tender AI Assistant with Source References** | **Not Implemented** | No conversational Q&A / RAG over the tender document. Current `pageNumber` is only an LLM-estimated integer without chunk citations or snippet verification. |
| 9 | **Bid Readiness Report** | **Not Implemented** | Only a basic `SummaryDashboard` (2 charts) and manual `"Audit Progress"` percentage exist. No Go/No-Go readiness score or executive summary report. |
| 10 | **PDF Report Export** | **Not Implemented** | Only CSV export (`exportToCSV`) is implemented. No formatted PDF compliance/readiness report generation exists. |

---

## I. Security Assessment

1. **CRITICAL — Client-Side Exposure of `GEMINI_API_KEY`:**
   - `vite.config.ts` lines 10–14 embed `GEMINI_API_KEY` into the frontend bundle via `define`. Anyone visiting the deployed app can extract the key and abuse quota/billing.
   - **Recommendation:** Move all `@google/genai` calls to `server.ts` behind authenticated API routes.
2. **HIGH — Unauthenticated / Weakly Protected Server Surface:**
   - `server.ts` defines `apiLimiter` (`express-rate-limit`) on line 32 but never mounts it (`app.use('/api', apiLimiter)` is missing).
   - No Firebase ID token verification middleware exists on the backend (`firebase-admin` is not installed).
3. **HIGH — Firestore Rules Gap:**
   - `firestore.rules` defines `isValidRequirement(req)` (lines 27–35) to validate requirement fields and string sizes, **but never calls it** inside `isValidAnalysisResult(res)` (lines 37–43). Unvalidated objects inside `requirements[]` can be written to Firestore.
4. **MEDIUM — External CDN Dependency for PDF Worker:**
   - `pdfService.ts` loads `https://unpkg.com/pdfjs-dist@.../build/pdf.worker.min.mjs`. Supply-chain compromise of external CDN or network/CSP restrictions will break or compromise PDF parsing. Bundle the worker locally.
5. **MEDIUM — File Upload & Memory Limits:**
   - No max file size check in `handleFileChange` (`src/App.tsx:209`). Large PDFs can freeze the browser tab.
   - `multer` is in `package.json` but unused; when moving to backend uploads, enforce strict file size limits, MIME/magic-byte checks, and ephemeral/encrypted storage.
6. **MEDIUM — Unhandled Error Throwing & Verbose Logging:**
   - `handleFirestoreError` (`src/App.tsx:70-83`) serializes user `email`, `uid`, and `path` into `console.error` and throws an uncaught `Error` inside async callbacks, risking React crashes without an `ErrorBoundary`.
7. **LOW — Sensitive Company Document Handling & Deployment Readiness:**
   - Currently, tender text is sent directly from browser to Gemini without server-side audit logging, tenant isolation, or data retention policies.
   - `firebase-applet-config.json` contains standard public Firebase web config (not a secret by itself, though Firestore rules must strictly enforce auth—which `isOwner(userId)` does for `users/{userId}/history`).

---

## J. Reusable Components

Keep and refine these existing assets:
- **`src/types.ts`:** Clean TypeScript interfaces (`Category`, `Status`, `Requirement`, `AnalysisResult`, `HistoryItem`)—extendable with `obligationType` and `citations`.
- **`src/components/SummaryDashboard.tsx`:** Well-structured Recharts BarChart & PieChart component with dark-mode support.
- **`src/lib/exportUtils.ts`:** Clean CSV export utility (add `priority` and `reasoning` columns).
- **`src/lib/firebase.ts` & `firestore.rules`:** Working Firebase Auth/Firestore setup and owner-scoped rules (once `isValidRequirement` is wired in).
- **`server.ts`:** Express + Vite middleware harness with `helmet`, `cors`, and `rateLimit` scaffolding ready for real `/api/v1/*` routes.
- **Compliance Matrix UI Patterns (`src/App.tsx`):** Search, category/keyword filters, batch selection, status pills, and the Requirement Insight slide-over drawer (after extracting into modular components).

---

## K. Required Improvements (Prioritized)

### P0: Critical (Must Fix Before Any Public/Demo Deployment)
1. **Move Gemini API Calls to Backend (`server.ts`):** Remove `GEMINI_API_KEY` from `vite.config.ts` `define` and create `POST /api/v1/analyze` on Express.
2. **Add Backend Auth & Rate Limiting:** Verify Firebase ID tokens (`firebase-admin`) on `/api/v1/*` routes and mount `apiLimiter`.
3. **Fix Firestore Validation Rule:** Call `isValidRequirement` (or validate elements) inside `firestore.rules` and ensure client edits (`updateRequirement`, `deleteRequirement`) persist back to Firestore.
4. **Fix Guest Page-Limit Bypass & Auth Error Leak:** Return/halt when Guest exceeds page limit (or enforce server-side), and clear `error` state on Guest login / Sign Out.

### P1: High Priority (Core Product & Reliability)
5. **Chunked Large-Document Pipeline:** Replace `substring(0, 45000)` with page-aware chunking + deduplication/merging so full 50–200+ page tenders are analyzed.
6. **Add Zod Output Validation & Grounded Citations:** Validate Gemini JSON responses with Zod, and require exact source quote snippets + verified page numbers.
7. **Mandatory / Optional / Conditional Classification:** Update prompt, schema, and UI badges to classify obligation level.
8. **OCR Fallback for Scanned PDFs:** Detect empty `getTextContent()` pages and route to OCR (e.g., Tesseract or Gemini multimodal PDF/page-image ingestion on the backend).
9. **Modularize `src/App.tsx`:** Split into `AuthGate`, `Header`, `UploadDropzone`, `ComplianceTable`, `RequirementDrawer`, and `HistoryDrawer`.
10. **Fix Dark Mode, Mobile H1 Overflow, and Dead Buttons:** Add `dark:` styles across `App.tsx`, use responsive typography (`text-4xl sm:text-6xl`), wire or remove `"Finalize Scan"`, and expose inline text editing.

### P2: Medium Priority (Target SaaS Features)
11. **Company Profile & Eligibility Checker:** Add Firestore `users/{uid}/companyProfile` and match tender requirements against company certifications, turnover, and experience.
12. **Missing Document Detection & Risk Scoring:** Extract required submission documents and compute a Bid Readiness & Risk score.
13. **Tender AI Assistant (RAG):** Chunk & embed tender pages to power a grounded Q&A chat with clickable page citations.
14. **Formatted PDF Report Export:** Add executive Bid Readiness + Compliance Matrix PDF export.

### P3: Future Enhancement (Startup Scale)
15. **Multi-Format Support (DOCX/XLSX):** Parse Word/Excel tender attachments server-side.
16. **Team Workspaces & RBAC:** Multi-user collaboration, comments, and assignment per requirement.
17. **Audit Logs, Billing (Stripe), & Background Job Queue:** Async worker queue (e.g., BullMQ/Cloud Tasks) for large tenders.

---

## L. Recommended Development Architecture

Evolve the existing stack incrementally without throwing away working pieces:

```text
┌─────────────────────────────────────────────────────────────────┐
│ Frontend (React 19 + Vite + Tailwind v4)                        │
│  - Modularized UI (Upload, Matrix, Company Profile, AI Chat)    │
│  - Firebase Auth (Google Sign-In -> ID Token)                   │
│  - Local pdfjs-dist worker (bundled, no unpkg CDN)              │
└───────────────────────────┬─────────────────────────────────────┘
                            │ HTTPS + Bearer <Firebase ID Token>
┌───────────────────────────▼─────────────────────────────────────┐
│ Backend API (Express 4 / server.ts)                             │
│  - helmet, cors, express-rate-limit, firebase-admin auth        │
│  - multer upload + pdf-parse / OCR / chunker                    │
│  - POST /api/v1/analyze (chunked Gemini extraction + Zod)       │
│  - POST /api/v1/eligibility (Company Profile vs Requirements)   │
│  - POST /api/v1/chat (Grounded Tender Q&A with page citations)  │
└───────────────────────────┬─────────────────────────────────────┘
                            │
        ┌───────────────────┴───────────────────┐
        ▼                                       ▼
┌───────────────────┐                 ┌───────────────────────────┐
│ Google Gemini API │                 │ Firebase Firestore        │
│ (Server-side key) │                 │ - users/{uid}/history     │
└───────────────────┘                 │ - users/{uid}/profile     │
                                      └───────────────────────────┘
```

---

## M. Step-by-Step Development Roadmap (Solo Developer)

- **Phase 1 — Security & Stability Hardening (Week 1):**
  - Move Gemini calls to `server.ts` (`/api/v1/analyze`), remove `GEMINI_API_KEY` from `vite.config.ts`, mount `apiLimiter`, and verify Firebase ID tokens.
  - Fix UI bugs: dark mode, mobile H1 overflow, residual auth error, `index.html` title, dead `"Finalize Scan"` button, and Firestore persistence on requirement edits.
  - Bundle `pdfjs-dist` worker locally instead of `unpkg.com`.
- **Phase 2 — Reliable AI & Large-Document Pipeline (Week 2):**
  - Implement page-aware text chunking + deduplication (removing the 45k char truncation).
  - Add Zod validation, `Mandatory / Optional / Conditional` classification, and exact quote grounding.
  - Add scanned-PDF detection + multimodal/OCR fallback.
- **Phase 3 — Core SaaS Differentiators (Weeks 3–4):**
  - Build Company Profile Management (`users/{uid}/profile`).
  - Implement Company Eligibility Checker & Missing Document Detection.
  - Add Risk & Compliance Scoring + Bid Readiness Report view.
- **Phase 4 — AI Assistant & PDF Export (Week 5):**
  - Implement Tender AI Assistant (page-indexed RAG Q&A with source citations).
  - Add formatted PDF Report Export alongside CSV.
- **Phase 5 — Polish & Deployment (Week 6):**
  - Refactor `src/App.tsx` into clean feature modules, add automated tests (Vitest + Playwright), and deploy to Cloud Run / Render / Railway with environment secrets.

---

## N. Final Recommendation

1. **Is the current project a good foundation?**  
   **Yes, as a UI/UX and data-model prototype**, it is a solid starting point—especially the Compliance Matrix interactions, Recharts dashboard, TypeScript types, and Firebase Auth/Firestore scaffolding. However, it is **not** production- or startup-ready as-is due to client-side API key exposure and single-shot 45k-character truncation.
2. **What should we reuse?**  
   Reuse `src/types.ts`, `src/components/SummaryDashboard.tsx`, `src/lib/exportUtils.ts`, `src/lib/firebase.ts`, `firestore.rules` (hardened), `server.ts` (as the Express host), and the Compliance Matrix/Insight Drawer UI patterns from `src/App.tsx`.
3. **What should we rebuild?**  
   Rebuild the **AI & PDF pipeline** on the backend (`server.ts`), replace `vite.config.ts` client key injection, refactor monolithic `src/App.tsx` into modular components, and remove dead Supabase boilerplate (`supabase_schema.sql`, unused deps) unless you intentionally choose Supabase over Firebase.
4. **What is the biggest technical challenge?**  
   **Accurate, hallucination-free extraction and eligibility matching across large (50–200+ page) or scanned tender PDFs**—ensuring chunked extraction does not miss or duplicate requirements and every flagged requirement maps back to a verifiable page and quote.
5. **What should be our first development task?**  
   **Eliminate the P0 security exposure:** move `analyzeRequirements` from `src/services/geminiService.ts` to a rate-limited, auth-protected `POST /api/v1/analyze` endpoint in `server.ts`, and remove `GEMINI_API_KEY` from `vite.config.ts`.

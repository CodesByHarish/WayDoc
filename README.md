# WayDoc Govt

**Your way through govt documents.**

[![Visit Website](https://img.shields.io/badge/Visit_Website-waydoc.vercel.app-10B981?style=for-the-badge)](https://waydoc.vercel.app/)

WayDoc Govt maps conflicting government certificate requirements into a dependency graph, uncovers published legal exceptions and circulars, and helps citizens navigate live government portals step-by-step.

---

## Core Modules

### 1. Dependency & Roadmap Engine (Web Workspace)
- **Map & Detect Loops**: Ingests portal checklists and policy PDFs into a directed dependency graph using NetworkX to isolate circular deadlocks (`BLOCKED LOOP`) from normal missing prerequisites (`BLOCKED`).
- **Find Published Exceptions**: Cross-references circulars and gazette exceptions (via Groq Cloud + PyMuPDF) to uncover valid alternate proofs that break circular dependencies.
- **Progressive Sub-Graph Drill-Down**: Renders a clean depth-1 Main Graph of direct prerequisites with **"How to get →"** drill-downs for every supporting proof.
- **Official Portal Links & Fees**: Displays verified `.gov.in` / `.nic.in` portal links, estimated fees, and processing timelines inside the Evidence panel.
- **Go-to-Counter Checklist**: Exports a clean A4 printable PDF or plain-text checklist with `[x]` / `[ ]` status markers and officer-ready circular citations.

### 2. Chrome Side-Panel Portal Co-Pilot (Extension)
- **Download Extension**: [Latest Release (`waydoc-govt.zip`)](https://github.com/TEJAS-creator/WayDoc-Govt/releases/latest/download/waydoc-govt.zip)
- **Step-by-Step Architecture**:
  1. **Govt Portal**: Targets live `.gov.in` pages (PAN, Passport, Post, e-Khata) across Kannada, Hindi, and English.
  2. **Content Script** (`extension/content.js`): Scans visible inputs, modals, and language in real time using `MutationObserver`.
  3. **Service Worker** (`extension/background.js`): Coordinates Manifest V3 per-tab zoom and message routing.
  4. **Groq AI Proxy** (`server/groq-proxy.js`): Keeps `GROQ_API_KEY` private on the server with 429 fallback and low-token mode.
  5. **Side Panel UI**: Streams multilingual guidance with inline Click / Prev / Next and 0-token caching.
- **Ring Highlight & Safe Auto-Fill**: Locks a selector ring onto the exact DOM input and stores profile data strictly in `chrome.storage.local` (never uploaded, skips OTP/CAPTCHA, never auto-submits).

---

## Tech Stack

- **Frontend**: Next.js (App Router), TypeScript, Tailwind CSS, React Flow, Framer Motion, Lucide Icons
- **Backend**: FastAPI, Uvicorn, NetworkX, Pydantic, PyMuPDF, HTTPX, WebSockets, Groq Cloud API
- **Extension**: Chrome Manifest V3, Side Panel & Tabs API, MutationObserver, Node.js Proxy, `chrome.storage.local`

---

## Local Development

### 1. Backend (`/backend`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Add your GROQ_API_KEY inside backend/.env
uvicorn main:app --host 0.0.0.0 --port 8000
```

### 2. Frontend (`/frontend`)
```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the dashboard, or go directly to `/workspace` to start a new investigation.

---

## Deploying to Vercel

1. Import `CodesByHarish/WayDoc` in [Vercel](https://vercel.com/new).
2. Set **Root Directory** to `frontend` (Framework Preset: **Next.js**).
3. Add Environment Variables in Vercel (pointing to your hosted FastAPI backend):
   - `NEXT_PUBLIC_API_URL` = `https://your-backend-host.com`
   - `NEXT_PUBLIC_WS_URL` = `wss://your-backend-host.com/ws/investigate`
4. Deploy. The FastAPI backend already allows `https://*.vercel.app` via `CORSMiddleware` (and any custom domains via `ALLOWED_ORIGINS`).


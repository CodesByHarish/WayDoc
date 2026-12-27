# WayDoc Govt

**Your way through govt documents.**

[![Visit Website](https://img.shields.io/badge/Visit_Website-waydoc.vercel.app-10B981?style=for-the-badge)](https://waydoc.vercel.app/)

---

## 1. WayDoc Govt Web Platform

**Live Deployment:** [https://waydoc.vercel.app/](https://waydoc.vercel.app/)

Government certificate applications often trap citizens in circular dependency loops (e.g., *Income Certificate requires Residence Certificate, Residence Certificate requires Ration Card, Ration Card requires Income Certificate*). **WayDoc Govt** maps conflicting government certificate requirements into an interactive dependency graph, uncovers published legal exceptions from circulars, and produces an actionable filing roadmap.

### Screenshots

**Home Dashboard — Dual-Track Workspace & Extension Portal**
![WayDoc Govt Dashboard](./docs/screenshots/dashboard.jpg)

**Interactive Dependency Workspace — Live Node Toggles, Sub-Graphs & Counter Checklist**
![WayDoc Govt Workspace](./docs/screenshots/workspace.jpg)

### Website Workflow

1. **Goal & Jurisdiction Intake**: Enter any document goal (e.g., *Passport*, *Driving License*, *Income Certificate*) and jurisdiction, or optionally upload a policy PDF / paste circular text.
2. **Rule Extraction & Graph Solving**: PyMuPDF + Groq Cloud extract structured `AND`/`OR` prerequisites and published exceptions; NetworkX runs cycle detection (`nx.simple_cycles`) and fixed-point reachability solving.
3. **Interactive Depth-1 Graph & Drill-Down**: View direct prerequisites cleanly on the canvas, toggle owned documents directly on each node, and click **How to get →** to drill into sub-graphs or detect hidden loops.
4. **Evidence, Portal Links & Counter Checklist**: Inspect laws, page citations, estimated fees, processing times, and official `.gov.in` / `.nic.in` links; export an A4 printable PDF or plain-text **Go-to-Counter** checklist, or draft a formal clarification letter when a route is blocked.

### Website Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | Next.js (App Router), TypeScript, Tailwind CSS, React Flow, Framer Motion, Lucide Icons |
| **Backend** | FastAPI, Uvicorn, NetworkX, Pydantic, PyMuPDF (`fitz`), HTTPX, WebSockets |
| **AI & Inference** | Groq Cloud API (`openai/gpt-oss-120b`), SHA-256 In-Memory Rule Cache, PII Redaction |
| **Deployment** | Vercel Services (`vercel.json` monorepo routing for Next.js + FastAPI) |

---

## 2. WayDoc Govt Chrome Extension (Side-Panel Co-Pilot)

Need assistance navigating live government websites? The **WayDoc Govt Chrome Extension** brings step-by-step multilingual guidance, ring highlights, and safe local-only form auto-fill directly into your browser's Side Panel.

- **Download Latest Release:** [Download WayDoc Govt Extension (`waydoc-govt.zip`)](https://github.com/TEJAS-creator/WayDoc-Govt/releases/latest/download/waydoc-govt.zip)
- **Extension Repository & Reference:** [https://github.com/TEJAS-creator/WayDoc-Govt](https://github.com/TEJAS-creator/WayDoc-Govt)

### Extension Workflow

1. **Govt Portal (`Any .gov.in / Web Page`)**: Targets live portals (PAN, Passport, Post, e-Khata) across Kannada, Hindi, and English.
2. **Content Script (`extension/content.js`)**: Uses `MutationObserver` to build `(y, x)` flow groups, detect modals, skip hidden masks, and identify page script/language.
3. **Service Worker (`extension/background.js`)**: Relays scan, AI, and highlight messages across tabs with automatic per-tab Full-View zoom and 100% restore on close.
4. **Groq AI Proxy (`server/groq-proxy.js + .env`)**: Keeps `GROQ_API_KEY` private on the server with zero-skip safety net, 429 fallback, and low-token mode.
5. **Side Panel UI (`sidepanel.html / css / js`)**: Guides users step-by-step with inline Click / Prev / Next controls and a 0-token cache.
6. **Ring Highlight & Safe Auto-Fill**:
   - **Ring Highlight & Live Sync**: Locks a selector ring onto the exact DOM input, prunes hidden fields, and auto-advances on dropdown/radio selection.
   - **Safe Profile & Form Auto-Fill**: Stores personal data strictly in `chrome.storage.local` (never uploaded), previews fields before filling, skips OTP/CAPTCHA/uploads, and never auto-submits.

### Extension Tech Stack

- Chrome Manifest V3
- Chrome Side Panel & Tabs API
- HTML5, CSS3, Vanilla JavaScript
- `MutationObserver`
- Node.js Proxy (`.env`)
- Groq API (`qwen3.8-27b` / `gpt-oss-20b`)
- `chrome.storage.local`

---

## Local Development

### Backend (`/backend`)
```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\activate
pip install -r requirements.txt
copy .env.example .env
# Add your GROQ_API_KEY in backend/.env
uvicorn main:app --host 0.0.0.0 --port 8000
```

### Frontend (`/frontend`)
```powershell
cd frontend
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) to view the dashboard or `/workspace` to start an investigation.

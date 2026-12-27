import asyncio
import json
import logging
import os
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import fitz
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Request, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from engine.graph_solver import solve_roadmap
from engine.groq_extractor import (
    auto_generate_rules,
    draft_clarification_letter,
    extract_rules_from_text,
)

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent
SAMPLE_RAHUL_PATH = BASE_DIR / "data" / "sample_rahul.json"

app = FastAPI(
    title="WayDoc Govt API",
    description="Your way through govt documents. Backend service for mapping circular government document loops and finding published exceptions.",
    version="0.1.0",
)

allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "")
extra_origins = [o.strip() for o in allowed_origins_env.split(",") if o.strip()]

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        *extra_origins,
    ],
    allow_origin_regex=r"https://.*\.vercel\.app",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class SolveRequest(BaseModel):
    owned_docs: list[str] = Field(default_factory=list)
    target_doc: str = "scholarship_form"
    focus_doc: str | None = None
    custom_rules: list[dict[str, Any]] | None = None
    rules: list[dict[str, Any]] | None = None
    is_custom: bool = False
    goal_text: str = ""
    jurisdiction: str = "India"
    age: int | None = None


class AutoRulesRequest(BaseModel):
    goal_text: str
    jurisdiction: str = "India"
    age: int | None = None


class ExtractTextRequest(BaseModel):
    text: str
    source_name: str = "Uploaded Text"
    page_number: int = 1


class ClarificationRequest(BaseModel):
    goal_text: str = "I need an income certificate for a scholarship"
    missing_docs: list[str] = Field(default_factory=list)
    cycles_detected: list[list[str]] = Field(default_factory=list)
    target_doc: str = "scholarship_form"


def _load_rahul_sample() -> dict[str, Any]:
    if not SAMPLE_RAHUL_PATH.exists():
        raise HTTPException(status_code=404, detail="Sample data file not found.")
    with SAMPLE_RAHUL_PATH.open("r", encoding="utf-8") as f:
        return json.load(f)


@app.get("/health")
async def health_check():
    """Return service health status without exposing sensitive credentials."""
    return {
        "status": "ok",
        "service": "waydoc-govt-backend",
        "model": os.getenv("GROQ_MODEL", "openai/gpt-oss-120b"),
        "groq_configured": bool(os.getenv("GROQ_API_KEY")),
    }


@app.get("/api/sample/rahul")
async def get_sample_rahul():
    """Return Rahul's sample case data including citizen goal, wallet docs, and rules."""
    return _load_rahul_sample()


@app.post("/api/auto-rules")
async def auto_rules_endpoint(payload: AutoRulesRequest):
    """Automatically infer government document dependency rules from a goal, jurisdiction, and age."""
    return await auto_generate_rules(
        goal_text=payload.goal_text,
        jurisdiction=payload.jurisdiction,
        age=payload.age,
    )


@app.post("/api/solve")
async def solve_case(payload: SolveRequest):
    """Run cycle detection and fixed-point reachability solver for the given owned_docs and target_doc."""
    provided_rules = payload.custom_rules or payload.rules
    if provided_rules:
        return solve_roadmap(
            rules=provided_rules,
            owned_docs=payload.owned_docs,
            target_doc=payload.target_doc,
            documents_meta={},
            focus_doc=payload.focus_doc,
        )

    if payload.is_custom and payload.goal_text.strip():
        auto_result = await auto_generate_rules(
            goal_text=payload.goal_text,
            jurisdiction=payload.jurisdiction,
            age=payload.age,
        )
        effective_target = (
            payload.target_doc.strip()
            if payload.target_doc.strip() and payload.target_doc != "scholarship_form"
            else auto_result["target_doc"]
        )
        elig = auto_result.get("eligibility")
        if isinstance(elig, dict) and elig.get("eligible") is False:
            return {
                "reachable": False,
                "target_doc": effective_target,
                "focus_doc": None,
                "eligibility": elig,
                "cycles_detected": [],
                "steps": [],
                "blocked_by": [],
                "auto_rules": auto_result,
                "graph_data": {"nodes": [], "edges": []},
            }
        solution = solve_roadmap(
            rules=auto_result["rules"],
            owned_docs=payload.owned_docs,
            target_doc=effective_target,
            documents_meta={},
            focus_doc=payload.focus_doc,
        )
        solution["auto_rules"] = auto_result
        return solution

    sample = _load_rahul_sample()
    return solve_roadmap(
        rules=sample["rules"],
        owned_docs=payload.owned_docs,
        target_doc=payload.target_doc,
        documents_meta=sample.get("documents", {}),
        focus_doc=payload.focus_doc,
    )


@app.post("/api/extract")
async def extract_rules(request: Request):
    """
    Extract dependency and exception rules from either raw JSON text
    or an uploaded PDF file (processed page-by-page via PyMuPDF).
    """
    content_type = request.headers.get("content-type", "").lower()

    if "multipart/form-data" in content_type:
        form = await request.form()
        uploaded = form.get("file")
        if not uploaded or not hasattr(uploaded, "read"):
            raise HTTPException(
                status_code=400,
                detail="Missing 'file' field in multipart/form-data request.",
            )

        pdf_bytes = await uploaded.read()
        if not pdf_bytes:
            raise HTTPException(status_code=400, detail="Uploaded PDF file is empty.")

        source_name = str(form.get("source_name") or uploaded.filename or "Uploaded PDF")

        try:
            doc = fitz.open(stream=pdf_bytes, filetype="pdf")
        except Exception as exc:
            raise HTTPException(status_code=400, detail=f"Invalid PDF file: {exc}")

        all_rules: list[dict[str, Any]] = []
        total_tokens = 0
        pages_processed = 0
        error_payload: dict[str, Any] | None = None

        try:
            for page_idx in range(len(doc)):
                page_text = doc[page_idx].get_text("text").strip()
                if not page_text:
                    continue
                pages_processed += 1
                result = await extract_rules_from_text(
                    text=page_text,
                    source_name=source_name,
                    page_number=page_idx + 1,
                )
                total_tokens += int(result.get("tokens_used", 0))
                if result.get("error"):
                    error_payload = result
                    break
                all_rules.extend(result.get("rules", []))
        finally:
            doc.close()

        if error_payload:
            return {
                "error": error_payload["error"],
                "error_code": error_payload.get("error_code"),
                "rules": all_rules,
                "tokens_used": total_tokens,
                "pages_processed": pages_processed,
                "source_name": source_name,
            }

        return {
            "rules": all_rules,
            "tokens_used": total_tokens,
            "pages_processed": pages_processed,
            "source_name": source_name,
        }

    # Raw text JSON branch
    try:
        body = await request.json()
        payload = ExtractTextRequest(**body)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid JSON payload: {exc}")

    return await extract_rules_from_text(
        text=payload.text,
        source_name=payload.source_name,
        page_number=payload.page_number,
    )


@app.post("/api/draft-clarification")
async def draft_clarification(payload: ClarificationRequest):
    """Draft an official clarification letter when no document route is reachable."""
    return await draft_clarification_letter(
        goal_text=payload.goal_text,
        missing_docs=payload.missing_docs,
        cycles_detected=payload.cycles_detected,
        target_doc=payload.target_doc,
    )


def _ws_event(
    event_type: str,
    step: str,
    message: str,
    source: str | None = None,
    payload: Any = None,
) -> dict[str, Any]:
    return {
        "type": event_type,
        "step": step,
        "message": message,
        "source": source,
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "payload": payload,
    }


logger = logging.getLogger("loopbreaker.ws")


@app.websocket("/ws/investigate")
async def investigate_ws(websocket: WebSocket):
    """Stream step-by-step LoopBreaker investigation events and solver output over WebSocket."""
    await websocket.accept()
    try:
        while True:
            raw_data = await websocket.receive_json()
            data = raw_data if isinstance(raw_data, dict) else {}
            raw_owned = data.get("owned_docs")
            owned_docs = (
                [str(d) for d in raw_owned if isinstance(d, str)]
                if isinstance(raw_owned, list)
                else []
            )
            target_doc = str(data.get("target_doc") or "")
            focus_doc = str(data.get("focus_doc") or "").strip() or None
            goal_text = str(
                data.get("goal_text") or "Income Certificate for Scholarship"
            )
            jurisdiction = str(data.get("jurisdiction") or "Bengaluru Urban, Karnataka")
            raw_age = data.get("age")
            age = int(raw_age) if isinstance(raw_age, (int, float)) or (isinstance(raw_age, str) and raw_age.strip().isdigit()) else None
            is_custom_mode = bool(data.get("is_custom"))

            provided_rules = data.get("custom_rules") or data.get("rules")
            has_custom_rules = isinstance(provided_rules, list) and len(provided_rules) > 0
            auto_result: dict[str, Any] | None = None

            if has_custom_rules:
                rules = provided_rules
                documents_meta: dict[str, Any] = {}
                target_doc = target_doc or "target_certificate"
                source_names = sorted(
                    {
                        str(r.get("source_name") or r.get("source") or "Custom Policy")
                        for r in rules
                    }
                )
            elif is_custom_mode:
                # 1. Status: Parsing custom goal & jurisdiction
                await websocket.send_json(
                    _ws_event(
                        "status",
                        "parse_goal",
                        f"Parsing citizen goal for {jurisdiction}...",
                        source="Citizen Intake",
                        payload={"goal_text": goal_text, "jurisdiction": jurisdiction},
                    )
                )
                await asyncio.sleep(0.25)

                # 2. Log: Auto-researching standard requirements
                await websocket.send_json(
                    _ws_event(
                        "log",
                        "auto_research",
                        f"No policy PDF uploaded — WayDoc Govt researched standard requirements for {goal_text}...",
                        source="Groq Auto-Researcher",
                        payload={"goal_text": goal_text, "jurisdiction": jurisdiction},
                    )
                )
                auto_result = await auto_generate_rules(
                    goal_text=goal_text,
                    jurisdiction=jurisdiction,
                    age=age,
                )
                elig = auto_result.get("eligibility")
                if isinstance(elig, dict) and elig.get("eligible") is False:
                    ineligible_target = target_doc or auto_result["target_doc"]
                    await websocket.send_json(
                        _ws_event(
                            "result",
                            "ineligible",
                            elig.get("reason") or "Applicant is not eligible.",
                            source=elig.get("source") or "Eligibility Check",
                            payload={
                                "reachable": False,
                                "target_doc": ineligible_target,
                                "focus_doc": None,
                                "eligibility": elig,
                                "cycles_detected": [],
                                "steps": [],
                                "blocked_by": [],
                                "auto_rules": auto_result,
                                "graph_data": {"nodes": [], "edges": []},
                            },
                        )
                    )
                    continue
                rules = auto_result["rules"]
                documents_meta = {}
                if not target_doc:
                    target_doc = auto_result["target_doc"]
                source_names = sorted(
                    {
                        str(r.get("source_name") or "AI Inferred Guidelines")
                        for r in rules
                    }
                )
            else:
                sample = _load_rahul_sample()
                rules = sample["rules"]
                documents_meta = sample.get("documents", {})
                target_doc = target_doc or "scholarship_form"
                source_names = [
                    "Scholarship Circular 2026 (p. 2)",
                    "Revenue Rules 2025 (p. 4)",
                    "PDS Guidelines 2025 (p. 11)",
                ]

            if not is_custom_mode or has_custom_rules:
                # 1. Status: Parsing goal & jurisdiction
                await websocket.send_json(
                    _ws_event(
                        "status",
                        "parse_goal",
                        (
                            f"Parsing custom goal and target document ({target_doc})..."
                            if has_custom_rules
                            else "Parsing citizen goal and confirming jurisdiction (Bengaluru Urban)..."
                        ),
                        source="Citizen Intake",
                        payload={"goal_text": goal_text, "target_doc": target_doc},
                    )
                )
                await asyncio.sleep(0.3)

                # 2. Log: Reading core circulars
                await websocket.send_json(
                    _ws_event(
                        "log",
                        "read_circulars",
                        (
                            f"Loading {len(rules)} custom rule(s) from {', '.join(source_names)}..."
                            if has_custom_rules
                            else "Reading Scholarship Circular 2026 (p. 2), Revenue Rules 2025 (p. 4), PDS Guidelines 2025 (p. 11)..."
                        ),
                        source="Custom Rules" if has_custom_rules else "Official Circulars",
                        payload={"sources": source_names},
                    )
                )
                await asyncio.sleep(0.3)

            # 3. Log: Conditional exception extracted
            await websocket.send_json(
                _ws_event(
                    "log",
                    "extract_exceptions",
                    (
                        f"Evaluating {len(rules)} inferred dependency rules & alternatives..."
                        if auto_result
                        else "Evaluating AND/OR exception alternatives across custom rules..."
                        if has_custom_rules
                        else "Groq Cloud extracted conditional exception on Fictional Demo Circular (p. 7)."
                    ),
                    source="Groq Auto-Researcher"
                    if auto_result
                    else "Groq Extractor"
                    if has_custom_rules
                    else "Fictional Demo Circular",
                    payload=(
                        {"rule_count": len(rules)}
                        if (auto_result or has_custom_rules)
                        else {"page": 7, "document": "residence_certificate"}
                    ),
                )
            )
            await asyncio.sleep(0.3)

            # 5. Run solve_roadmap with live owned_docs list
            solution = solve_roadmap(
                rules=rules,
                owned_docs=owned_docs,
                target_doc=target_doc,
                documents_meta=documents_meta,
                focus_doc=focus_doc,
            )
            if auto_result:
                solution["auto_rules"] = auto_result

            # 4. Log: Report exact cycle found
            cycles = solution.get("cycles_detected", [])
            if cycles:
                cycle_str = " -> ".join(cycles[0] + [cycles[0][0]])
                cycle_msg = f"Running NetworkX cycle detection... Found cycle: {cycle_str}"
            else:
                cycle_msg = "Running NetworkX cycle detection... No circular loops detected."

            await websocket.send_json(
                _ws_event(
                    "log",
                    "cycle_detection",
                    cycle_msg,
                    source="NetworkX Engine",
                    payload={"cycles_detected": cycles},
                )
            )
            await asyncio.sleep(0.25)

            # 6. Emit final solver result
            await websocket.send_json(
                _ws_event(
                    "result",
                    "roadmap_solved",
                    (
                        "Actionable roadmap unlocked."
                        if solution.get("reachable")
                        else "Target document remains blocked by missing prerequisites."
                    ),
                    source="WayDoc Solver",
                    payload=solution,
                )
            )
    except WebSocketDisconnect:
        logger.info("WebSocket client disconnected from /ws/investigate")
        return
    except Exception as exc:
        logger.error("Error in /ws/investigate: %s", exc)
        traceback.print_exc()
        try:
            await websocket.send_json(
                _ws_event(
                    "status",
                    "error",
                    f"Investigation error: {exc}",
                    source="WayDoc Backend",
                    payload={"error": str(exc)},
                )
            )
        except Exception:
            pass

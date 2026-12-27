from __future__ import annotations

import hashlib
import json
import os
import re
from typing import Any

import httpx
from dotenv import load_dotenv

load_dotenv()

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"
DEFAULT_GROQ_MODEL = "openai/gpt-oss-120b"

# In-memory cache keyed by SHA-256 of (text + source_name + page_number)
_EXTRACTION_CACHE: dict[str, dict[str, Any]] = {}

SYSTEM_PROMPT = """You are a precise legal and government-circular rule extractor for WayDoc Govt.
Given redacted text from a government circular, portal checklist, or PDF page, extract all document dependency and exception rules.

Return ONLY valid JSON with a top-level object matching this exact schema:
{
  "rules": [
    {
      "document": "snake_case_document_id",
      "requires_all": ["doc_id_1", "doc_id_2"],
      "alternatives": [["alt_doc_1", "alt_doc_2"]],
      "exception_note": "Brief summary of any exception, waiver, or circular clause, or empty string if none.",
      "source_name": "Provided source name",
      "page_number": 1,
      "confidence": 0.95,
      "status": "verified"
    }
  ]
}

Rules:
- Use concise lowercase snake_case identifiers for document IDs (e.g., "income_certificate", "residence_certificate", "ration_card", "electricity_bill", "school_leaving_certificate", "student_id", "birth_certificate", "scholarship_form").
- "requires_all" is the standard AND-list of prerequisites.
- "alternatives" is a list of OR groups, where each inner list is an AND-group of documents that satisfies an exception/waiver for "document". Use [] if there are no alternatives.
- "status" MUST be "verified" if confidence >= 0.8 and requirements are explicit, otherwise "needs_review".
- Do not include any markdown, commentary, or extra keys outside the JSON object."""


def _redact_pii(text: str) -> str:
    """Redact common PII patterns (Aadhaar-like 12-digit IDs, PAN, phone, email) before sending to Groq."""
    redacted = re.sub(r"\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b", "[REDACTED_ID]", text)
    redacted = re.sub(r"\b[A-Z]{5}\d{4}[A-Z]\b", "[REDACTED_PAN]", redacted)
    redacted = re.sub(
        r"\b(?:\+?\d{1,3}[\s-]?)?[6-9]\d{9}\b", "[REDACTED_PHONE]", redacted
    )
    redacted = re.sub(
        r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b",
        "[REDACTED_EMAIL]",
        redacted,
    )
    return redacted


def _cache_key(text: str, source_name: str, page_number: int) -> str:
    payload = f"{text}|{source_name}|{page_number}".encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _parse_json_content(raw_content: str) -> dict[str, Any]:
    cleaned = raw_content.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    return json.loads(cleaned)


def _normalize_rules(
    raw_rules: list[dict[str, Any]], source_name: str, page_number: int
) -> list[dict[str, Any]]:
    normalized: list[dict[str, Any]] = []
    for item in raw_rules:
        if not isinstance(item, dict) or not item.get("document"):
            continue
        confidence = float(item.get("confidence", 0.7))
        confidence = max(0.0, min(1.0, confidence))
        status = item.get("status")
        if status not in ("verified", "needs_review"):
            status = "verified" if confidence >= 0.8 else "needs_review"

        normalized.append(
            {
                "document": str(item["document"]).strip(),
                "requires_all": [str(d).strip() for d in item.get("requires_all", [])],
                "alternatives": [
                    [str(d).strip() for d in group]
                    for group in item.get("alternatives", [])
                    if isinstance(group, list)
                ],
                "exception_note": str(item.get("exception_note", "")).strip(),
                "source_name": str(item.get("source_name") or source_name).strip(),
                "page_number": int(item.get("page_number") or page_number),
                "confidence": round(confidence, 3),
                "status": status,
            }
        )
    return normalized


async def extract_rules_from_text(
    text: str, source_name: str, page_number: int = 1
) -> dict[str, Any]:
    """
    Extract structured dependency and exception rules from circular text via Groq Cloud.
    Uses SHA-256 in-memory caching and returns graceful structured errors if GROQ_API_KEY is missing/invalid.
    """
    redacted_text = _redact_pii(text.strip())
    if not redacted_text:
        return {
            "rules": [],
            "tokens_used": 0,
            "cached": False,
            "source_name": source_name,
            "page_number": page_number,
        }

    key = _cache_key(redacted_text, source_name, page_number)
    if key in _EXTRACTION_CACHE:
        cached_result = _EXTRACTION_CACHE[key]
        return {
            **cached_result,
            "cached": True,
            "tokens_used": 0,
        }

    load_dotenv(override=False)
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    model = os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL

    if not api_key or api_key in ("your_groq_api_key_here", "CHANGEME"):
        return {
            "error": "GROQ_API_KEY is missing. Please set a valid GROQ_API_KEY in /backend/.env to enable live rule extraction.",
            "error_code": "MISSING_API_KEY",
            "rules": [],
            "tokens_used": 0,
            "cached": False,
            "source_name": source_name,
            "page_number": page_number,
        }

    user_prompt = (
        f"Source Name: {source_name}\n"
        f"Page Number: {page_number}\n\n"
        f"Circular / Checklist Text:\n{redacted_text}"
    )

    payload: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.1,
        "response_format": {"type": "json_object"},
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            response = await client.post(GROQ_API_URL, headers=headers, json=payload)

        if response.status_code in (401, 403):
            return {
                "error": "GROQ_API_KEY is invalid or unauthorized. Please update GROQ_API_KEY in /backend/.env.",
                "error_code": "INVALID_API_KEY",
                "rules": [],
                "tokens_used": 0,
                "cached": False,
                "source_name": source_name,
                "page_number": page_number,
            }

        if response.status_code == 429:
            return {
                "error": "Groq Cloud rate limit reached. Please retry shortly or use cached extractions.",
                "error_code": "RATE_LIMITED",
                "rules": [],
                "tokens_used": 0,
                "cached": False,
                "source_name": source_name,
                "page_number": page_number,
            }

        if response.status_code >= 400:
            return {
                "error": f"Groq API returned HTTP {response.status_code}: {response.text[:300]}",
                "error_code": "GROQ_API_ERROR",
                "rules": [],
                "tokens_used": 0,
                "cached": False,
                "source_name": source_name,
                "page_number": page_number,
            }

        data = response.json()
        usage = data.get("usage", {})
        tokens_used = int(usage.get("total_tokens", 0))
        content = data["choices"][0]["message"]["content"]
        parsed = _parse_json_content(content)
        rules = _normalize_rules(parsed.get("rules", []), source_name, page_number)

        result = {
            "rules": rules,
            "tokens_used": tokens_used,
            "model": model,
            "cached": False,
            "source_name": source_name,
            "page_number": page_number,
        }
        _EXTRACTION_CACHE[key] = result
        return result

    except (httpx.HTTPError, KeyError, IndexError, ValueError, json.JSONDecodeError) as exc:
        return {
            "error": f"Failed to extract rules from Groq Cloud: {exc}",
            "error_code": "EXTRACTION_FAILED",
            "rules": [],
            "tokens_used": 0,
            "cached": False,
            "source_name": source_name,
            "page_number": page_number,
        }


async def draft_clarification_letter(
    goal_text: str,
    missing_docs: list[str],
    cycles_detected: list[list[str]],
    target_doc: str = "scholarship_form",
) -> dict[str, Any]:
    """
    Draft a concise, polite official clarification email/letter citing the
    conflicting rules and asking which alternative proof is acceptable.
    """
    load_dotenv(override=False)
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    model = os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL

    missing_readable = ", ".join(d.replace("_", " ").title() for d in missing_docs) or "Required Supporting Proof"
    cycle_str = (
        " -> ".join(c.replace("_", " ").title() for c in (cycles_detected[0] + [cycles_detected[0][0]]))
        if cycles_detected
        else "Circular certificate dependency"
    )
    target_readable = target_doc.replace("_", " ").title()

    fallback_subject = f"Request for Alternative Proof Clarification — {target_readable}"
    fallback_letter = (
        f"To,\n"
        f"The Nodal Officer / Grievance Redressal Desk,\n"
        f"Bengaluru Urban District Administration\n\n"
        f"Subject: {fallback_subject}\n\n"
        f"Respected Sir/Madam,\n\n"
        f"I am applying for: {goal_text} (Target: {target_readable}). While assembling the required documents, "
        f"I encountered a circular dependency across the published portal checklists:\n"
        f"- Conflicting Cycle: {cycle_str}\n"
        f"- Missing Prerequisite: {missing_readable}\n\n"
        f"Because each certificate currently requires the next in the cycle and I do not possess {missing_readable}, "
        f"could you please clarify which published alternative proof or self-declaration is acceptable under existing "
        f"revenue/portal circulars to initiate the first step?\n\n"
        f"Thank you for your guidance.\n\n"
        f"Sincerely,\n"
        f"[Applicant Name]\n"
        f"[Contact Details]"
    )

    if not api_key or api_key in ("your_groq_api_key_here", "CHANGEME"):
        return {
            "subject": fallback_subject,
            "letter": fallback_letter,
            "tokens_used": 0,
            "model": model,
            "fallback": True,
            "warning": "GROQ_API_KEY is not configured; returned deterministic clarification template.",
        }

    system_prompt = (
        "You are an expert civic-tech legal assistant. Draft a concise, polite, formal clarification "
        "email/letter to a government nodal officer in Bengaluru Urban. Cite the exact conflicting circular "
        "dependency and missing document(s), and ask which published alternative proof or self-declaration is acceptable. "
        "Return ONLY valid JSON with keys: {\"subject\": \"...\", \"letter\": \"...\"}."
    )
    user_prompt = (
        f"Citizen Goal: {goal_text}\n"
        f"Target Document: {target_readable}\n"
        f"Missing Document(s): {missing_readable}\n"
        f"Conflicting Cycle: {cycle_str}\n"
    )

    payload: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=35.0) as client:
            response = await client.post(GROQ_API_URL, headers=headers, json=payload)

        if response.status_code >= 400:
            return {
                "subject": fallback_subject,
                "letter": fallback_letter,
                "tokens_used": 0,
                "model": model,
                "fallback": True,
                "warning": f"Groq API returned HTTP {response.status_code}; returned deterministic template.",
            }

        data = response.json()
        tokens_used = int(data.get("usage", {}).get("total_tokens", 0))
        parsed = _parse_json_content(data["choices"][0]["message"]["content"])
        return {
            "subject": str(parsed.get("subject") or fallback_subject).strip(),
            "letter": str(parsed.get("letter") or fallback_letter).strip(),
            "tokens_used": tokens_used,
            "model": model,
            "fallback": False,
        }
    except Exception as exc:
        return {
            "subject": fallback_subject,
            "letter": fallback_letter,
            "tokens_used": 0,
            "model": model,
            "fallback": True,
            "warning": f"Groq request failed ({exc}); returned deterministic template.",
        }


_AUTO_RULES_CACHE: dict[str, dict[str, Any]] = {}


def _normalize_slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", value.lower().strip()).strip("_")


def _to_doc_label(doc_id: str) -> str:
    return " ".join(w.capitalize() for w in doc_id.split("_") if w)


def _collect_discovered_docs(
    rules: list[dict[str, Any]], target_doc: str
) -> list[dict[str, str]]:
    ids: list[str] = []
    seen: set[str] = set()

    def add_id(doc_id: str) -> None:
        cleaned = doc_id.strip()
        if cleaned and cleaned not in seen:
            seen.add(cleaned)
            ids.append(cleaned)

    for rule in rules:
        add_id(str(rule.get("document", "")))
        for req in rule.get("requires_all", []):
            add_id(str(req))
        for alt_group in rule.get("alternatives", []):
            if isinstance(alt_group, list):
                for alt in alt_group:
                    add_id(str(alt))
    return [{"id": d, "label": _to_doc_label(d)} for d in ids if d != target_doc]


def _check_deterministic_eligibility(
    goal_text: str, age: int | None
) -> dict[str, Any] | None:
    """Fast deterministic age-eligibility check for well-known Indian statutory thresholds."""
    if age is None:
        return None
    g = goal_text.lower()

    if ("learner" in g or "ll" in g.split()) and "license" in g or "learner's license" in g or "learners license" in g:
        if age < 16:
            return {
                "eligible": False,
                "min_age": 16,
                "reason": f"At age {age}, you are not eligible for a Learner's License. Minimum age in India is 16 years (gearless up to 50cc with guardian consent) or 18 years (standard).",
                "source": "Motor Vehicles Act, 1988 · Section 4",
            }
    elif ("driving" in g or "driver" in g) and ("license" in g or "licence" in g):
        if age < 18:
            return {
                "eligible": False,
                "min_age": 18,
                "reason": f"At age {age}, you are not eligible for a permanent Driving License. Minimum legal age in India is 18 years.",
                "source": "Motor Vehicles Act, 1988 · Section 4",
            }
    elif "voter" in g or "epic" in g or "election" in g:
        if age < 18:
            return {
                "eligible": False,
                "min_age": 18,
                "reason": f"At age {age}, you are not eligible for a Voter ID (EPIC). Minimum age is 18 years.",
                "source": "Representation of the People Act, 1950 · Section 19",
            }
    elif "marriage" in g:
        if age < 18:
            return {
                "eligible": False,
                "min_age": 18,
                "reason": f"At age {age}, you are not eligible for Marriage Registration. Minimum legal age is 18 years (female) / 21 years (male).",
                "source": "Prohibition of Child Marriage Act, 2006",
            }
    elif "senior citizen" in g:
        if age < 60:
            return {
                "eligible": False,
                "min_age": 60,
                "reason": f"At age {age}, you are not eligible for a Senior Citizen Certificate. Minimum age is 60 years.",
                "source": "Maintenance and Welfare of Parents and Senior Citizens Act, 2007",
            }
    return None


async def auto_generate_rules(
    goal_text: str, jurisdiction: str = "India", age: int | None = None
) -> dict[str, Any]:
    """
    Check applicant eligibility first, then generate government document dependency rules
    for a citizen goal, jurisdiction, and optional applicant age using Groq Cloud.
    """
    cleaned_goal = goal_text.strip() or "Government Certificate"
    cleaned_jurisdiction = jurisdiction.strip() or "India"

    det_ineligible = _check_deterministic_eligibility(cleaned_goal, age)
    if det_ineligible:
        return {
            "target_doc": _normalize_slug(cleaned_goal) or "target_certificate",
            "eligibility": det_ineligible,
            "rules": [],
            "discovered_docs": [],
            "tokens_used": 0,
            "model": DEFAULT_GROQ_MODEL,
            "cached": False,
            "fallback": False,
        }

    age_key = str(age) if age is not None else "unspecified"
    cache_id = hashlib.sha256(
        f"{cleaned_goal.lower()}|{cleaned_jurisdiction.lower()}|{age_key}".encode(
            "utf-8"
        )
    ).hexdigest()

    if cache_id in _AUTO_RULES_CACHE:
        cached = _AUTO_RULES_CACHE[cache_id]
        return {**cached, "cached": True, "tokens_used": 0}

    load_dotenv(override=False)
    api_key = os.getenv("GROQ_API_KEY", "").strip()
    model = os.getenv("GROQ_MODEL", DEFAULT_GROQ_MODEL).strip() or DEFAULT_GROQ_MODEL

    slug = re.sub(r"[^a-z0-9]+", "_", cleaned_goal.lower()).strip("_")
    fallback_target = slug[:40] or "target_certificate"
    fallback_rules = [
        {
            "document": fallback_target,
            "requires_all": ["address_proof", "identity_proof"],
            "alternatives": [["aadhaar_card", "school_bonafide"]],
            "exception_note": f"Standard {cleaned_jurisdiction} portal checklist with Aadhaar + Bonafide alternative.",
            "source_name": f"{cleaned_jurisdiction} Citizen Portal Guidelines",
            "page_number": 1,
            "confidence": 0.78,
            "status": "ai_inferred",
        },
        {
            "document": "address_proof",
            "requires_all": ["utility_bill"],
            "alternatives": [["rent_agreement", "bank_passbook"]],
            "exception_note": "Registered rent agreement or bank passbook accepted if utility bill is unavailable.",
            "source_name": "General Verification Circular",
            "page_number": 2,
            "confidence": 0.8,
            "status": "ai_inferred",
        },
    ]

    if not api_key or api_key in ("your_groq_api_key_here", "CHANGEME"):
        return {
            "target_doc": fallback_target,
            "rules": fallback_rules,
            "discovered_docs": _collect_discovered_docs(
                fallback_rules, fallback_target
            ),
            "tokens_used": 0,
            "model": model,
            "cached": False,
            "fallback": True,
        }

    system_prompt = """You are a civic-tech government eligibility researcher for WayDoc Govt.
Given a citizen's goal and jurisdiction, generate the realistic government document dependency rules for target_doc.

Return ONLY valid JSON matching this exact schema:
{
  "target_doc": "snake_case_target_doc",
  "eligibility": {
    "eligible": true,
    "min_age": null,
    "reason": "",
    "source": ""
  },
  "rules": [
    {
      "document": "snake_case_doc_id",
      "requires_all": ["prereq_1", "prereq_2"],
      "alternatives": [["alt_doc_1", "alt_doc_2"]],
      "exception_note": "Concise explanation of the standard rule or published alternative/exception.",
      "source_name": "Realistic Circular / Portal Guideline Name",
      "page_number": 1,
      "confidence": 0.85,
      "status": "ai_inferred",
      "action_info": {
        "portal_name": "Official Portal Name or Offline / Local Notary",
        "portal_url": "https://... (verified .gov.in / .nic.in URL or empty string if offline)",
        "estimated_fee": "₹40–₹100 or Free",
        "processing_time": "7–21 working days"
      }
    }
  ]
}

Guidelines:
- STEP 1 — CHECK ELIGIBILITY FIRST: Check whether the Applicant Age is legally eligible for the Citizen Goal in the given Jurisdiction. If the applicant is NOT eligible (e.g., age below statutory minimum or above maximum), set "eligibility.eligible": false, fill "min_age", "reason", and "source", and return "rules": [] (empty array). Do NOT generate document requirements for an ineligible applicant.
- CRITICAL: "target_doc" MUST EXACTLY match the "document" slug of at least one rule in "rules" (the root goal rule whose "requires_all" contains the direct prerequisites for "target_doc").
- STRICTLY REQUIRED ONLY: Include ONLY documents strictly mandatory for the given Applicant Age and Jurisdiction. Omit optional, situational, or age-gated documents that do not apply to the applicant's age.
  - For example, in India for a Learner's License or Driving License: Medical Certificate (Form 1A) and Vision Test Certificate are ONLY required if age >= 40 (or for commercial/transport licenses). If age < 40 (e.g., 18–39), do NOT include medical_certificate or vision_test_certificate. If age < 18, include parental consent.
  - For Passport: if age >= 18, do NOT include minor parental consent/birth-affidavit forms unless strictly required.
- Include ALL actual direct prerequisites required for target_doc (no artificial cap — whether 2, 5, or 8 documents).
- For each prerequisite that is NOT a simple leaf document, also include its sub-rules (how to obtain it, including any real circular dependency or published exception) in the same "rules" list.
- Keep basic leaf documents (like "aadhaar_card", "pan_card", "electricity_bill", "birth_certificate") without unnecessary sub-trees unless genuinely needed.
- Use concise lowercase snake_case IDs for all documents.
- Include realistic "alternatives" OR groups where official exceptions exist.
- For "action_info", ONLY use real official .gov.in / .nic.in URLs (e.g., https://sevasindhu.karnataka.gov.in, http://www.nadakacheri.karnataka.gov.in, https://www.passportindia.gov.in/psp, https://parivahan.gov.in/). Never invent fake domains. For offline documents (e.g., affidavit, passport photograph), set "portal_name": "Offline / Local Notary" and "portal_url": "".
- Set "status" to "ai_inferred" on every generated rule."""

    age_line = (
        f"Applicant Age: {age} years old\n"
        if age is not None
        else "Applicant Age: Standard Adult (assume 18–39 unless goal specifies otherwise)\n"
    )
    user_prompt = (
        f"Citizen Goal: {cleaned_goal}\n"
        f"Jurisdiction: {cleaned_jurisdiction}\n"
        f"{age_line}"
    )

    payload: dict[str, Any] = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.2,
        "response_format": {"type": "json_object"},
    }
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=45.0) as client:
            response = await client.post(GROQ_API_URL, headers=headers, json=payload)

        if response.status_code >= 400:
            return {
                "target_doc": fallback_target,
                "rules": fallback_rules,
                "discovered_docs": _collect_discovered_docs(
                    fallback_rules, fallback_target
                ),
                "tokens_used": 0,
                "model": model,
                "cached": False,
                "fallback": True,
            }

        data = response.json()
        tokens_used = int(data.get("usage", {}).get("total_tokens", 0))
        parsed = _parse_json_content(data["choices"][0]["message"]["content"])
        target_doc = _normalize_slug(
            str(parsed.get("target_doc") or fallback_target)
        ) or fallback_target

        raw_elig = parsed.get("eligibility")
        eligibility = (
            {
                "eligible": bool(raw_elig.get("eligible", True)),
                "min_age": raw_elig.get("min_age"),
                "reason": str(raw_elig.get("reason", "")).strip(),
                "source": str(raw_elig.get("source", "")).strip(),
            }
            if isinstance(raw_elig, dict)
            else {"eligible": True, "min_age": None, "reason": "", "source": ""}
        )

        if not eligibility["eligible"]:
            ineligible_result = {
                "target_doc": target_doc,
                "eligibility": eligibility,
                "rules": [],
                "discovered_docs": [],
                "tokens_used": tokens_used,
                "model": model,
                "cached": False,
                "fallback": False,
            }
            _AUTO_RULES_CACHE[cache_id] = ineligible_result
            return ineligible_result

        raw_rules = parsed.get("rules", [])
        normalized_rules: list[dict[str, Any]] = []
        for item in raw_rules:
            if not isinstance(item, dict) or not item.get("document"):
                continue
            doc_slug = _normalize_slug(str(item["document"]))
            if not doc_slug:
                continue
            raw_action = item.get("action_info")
            action_info = (
                {
                    "portal_name": str(raw_action.get("portal_name", "")).strip(),
                    "portal_url": str(raw_action.get("portal_url", "")).strip(),
                    "estimated_fee": str(raw_action.get("estimated_fee", "")).strip(),
                    "processing_time": str(raw_action.get("processing_time", "")).strip(),
                }
                if isinstance(raw_action, dict)
                else None
            )
            rule_entry: dict[str, Any] = {
                "document": doc_slug,
                "requires_all": [
                    _normalize_slug(str(d))
                    for d in item.get("requires_all", [])
                    if _normalize_slug(str(d))
                ],
                "alternatives": [
                    [
                        _normalize_slug(str(d))
                        for d in grp
                        if _normalize_slug(str(d))
                    ]
                    for grp in item.get("alternatives", [])
                    if isinstance(grp, list)
                ],
                "exception_note": str(item.get("exception_note", "")).strip(),
                "source_name": str(
                    item.get("source_name")
                    or f"{cleaned_jurisdiction} Portal Guidelines"
                ).strip(),
                "page_number": int(item.get("page_number") or 1),
                "confidence": float(item.get("confidence", 0.82)),
                "status": "ai_inferred",
            }
            if action_info:
                rule_entry["action_info"] = action_info
            normalized_rules.append(rule_entry)

        if not normalized_rules:
            normalized_rules = fallback_rules

        # Safeguard: ensure target_doc matches at least one rule's document field
        rule_docs = [r["document"] for r in normalized_rules]
        if target_doc not in rule_docs:
            substring_match = next(
                (
                    d
                    for d in rule_docs
                    if target_doc in d or d in target_doc
                ),
                None,
            )
            target_doc = substring_match or rule_docs[0]

        result = {
            "target_doc": target_doc,
            "eligibility": eligibility,
            "rules": normalized_rules,
            "discovered_docs": _collect_discovered_docs(
                normalized_rules, target_doc
            ),
            "tokens_used": tokens_used,
            "model": model,
            "cached": False,
            "fallback": False,
        }
        _AUTO_RULES_CACHE[cache_id] = result
        return result
    except Exception:
        return {
            "target_doc": fallback_target,
            "rules": fallback_rules,
            "discovered_docs": _collect_discovered_docs(
                fallback_rules, fallback_target
            ),
            "tokens_used": 0,
            "model": model,
            "cached": False,
            "fallback": True,
        }

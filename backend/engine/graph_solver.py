from __future__ import annotations

from collections import deque
from typing import Any
import networkx as nx


OFFICIAL_PORTAL_DEFAULTS: dict[str, dict[str, str]] = {
    "passport": {
        "portal_name": "Passport Seva",
        "portal_url": "https://www.passportindia.gov.in/psp",
        "estimated_fee": "₹1,500 (Fresh 36-page)",
        "processing_time": "7–21 working days",
    },
    "caste_certificate": {
        "portal_name": "Nadakacheri (AJSK)",
        "portal_url": "http://www.nadakacheri.karnataka.gov.in",
        "estimated_fee": "₹25–₹40",
        "processing_time": "15–21 working days",
    },
    "income_certificate": {
        "portal_name": "Nadakacheri (AJSK)",
        "portal_url": "http://www.nadakacheri.karnataka.gov.in",
        "estimated_fee": "₹25–₹40",
        "processing_time": "7–15 working days",
    },
    "residence_certificate": {
        "portal_name": "Nadakacheri (AJSK)",
        "portal_url": "http://www.nadakacheri.karnataka.gov.in",
        "estimated_fee": "₹25–₹40",
        "processing_time": "7–15 working days",
    },
    "domicile_certificate": {
        "portal_name": "Nadakacheri (AJSK)",
        "portal_url": "http://www.nadakacheri.karnataka.gov.in",
        "estimated_fee": "₹25–₹40",
        "processing_time": "7–15 working days",
    },
    "driving_license": {
        "portal_name": "Parivahan",
        "portal_url": "https://parivahan.gov.in/",
        "estimated_fee": "₹200–₹700",
        "processing_time": "7–14 working days",
    },
    "learners_license": {
        "portal_name": "Parivahan",
        "portal_url": "https://parivahan.gov.in/",
        "estimated_fee": "₹150–₹200",
        "processing_time": "1–7 working days",
    },
    "ration_card": {
        "portal_name": "Seva Sindhu",
        "portal_url": "https://sevasindhu.karnataka.gov.in",
        "estimated_fee": "Free / ₹50",
        "processing_time": "15–30 days",
    },
    "scholarship_form": {
        "portal_name": "Seva Sindhu",
        "portal_url": "https://sevasindhu.karnataka.gov.in",
        "estimated_fee": "Free",
        "processing_time": "15–30 days",
    },
    "birth_certificate": {
        "portal_name": "Seva Sindhu",
        "portal_url": "https://sevasindhu.karnataka.gov.in",
        "estimated_fee": "₹20–₹50",
        "processing_time": "7–15 working days",
    },
    "affidavit": {
        "portal_name": "Offline / Local Notary",
        "portal_url": "",
        "estimated_fee": "₹50–₹150",
        "processing_time": "Same day",
    },
    "passport_photograph": {
        "portal_name": "Offline / Photo Studio",
        "portal_url": "",
        "estimated_fee": "₹50–₹100",
        "processing_time": "Same day",
    },
}


def _resolve_action_info(
    doc_id: str, raw_action_by_doc: dict[str, dict[str, str]]
) -> dict[str, str]:
    """Merge rule-provided action_info with verified official portal defaults."""
    provided = raw_action_by_doc.get(doc_id, {})
    default = OFFICIAL_PORTAL_DEFAULTS.get(doc_id, {})

    portal_name = (
        provided.get("portal_name")
        or default.get("portal_name")
        or "Seva Sindhu"
    )
    # Preserve explicit offline markers when portal_name indicates offline
    if "offline" in portal_name.lower() or "notary" in portal_name.lower():
        portal_url = ""
    else:
        portal_url = (
            provided.get("portal_url")
            or default.get("portal_url")
            or "https://sevasindhu.karnataka.gov.in"
        )

    return {
        "portal_name": portal_name,
        "portal_url": portal_url,
        "estimated_fee": (
            provided.get("estimated_fee")
            or default.get("estimated_fee")
            or "₹25–₹100"
        ),
        "processing_time": (
            provided.get("processing_time")
            or default.get("processing_time")
            or "7–15 working days"
        ),
    }


def _build_dependency_graph(rules: list[dict[str, Any]]) -> nx.DiGraph:
    """Build a directed dependency graph where edges point from prerequisite -> target."""
    graph = nx.DiGraph()
    for rule in rules:
        target = rule["target"]
        graph.add_node(target)
        for req in rule.get("requires", []):
            graph.add_node(req)
            graph.add_edge(
                req,
                target,
                rule_id=rule.get("id", ""),
                rule_type=rule.get("type", "standard"),
                source=rule.get("source", ""),
                page=rule.get("page"),
                condition=rule.get("condition", ""),
            )
    return graph


def _collect_required_order(
    target_doc: str,
    owned_set: set[str],
    winning_rules: dict[str, dict[str, Any]],
) -> list[str]:
    """Return dependency-ordered list of unlocked docs needed to reach target_doc."""
    ordered: list[str] = []
    visited: set[str] = set()

    def dfs(doc: str) -> None:
        if doc in visited or doc in owned_set:
            return
        visited.add(doc)
        rule = winning_rules.get(doc)
        if rule:
            for req in rule.get("requires", []):
                dfs(req)
        ordered.append(doc)

    if target_doc in winning_rules:
        dfs(target_doc)
    return ordered


def _compute_blocked_by(
    target_doc: str,
    obtained: set[str],
    rules: list[dict[str, Any]],
    cycle_nodes: set[str],
) -> list[str]:
    """Find missing documents preventing target_doc from being reached."""
    rules_by_target: dict[str, list[dict[str, Any]]] = {}
    for rule in rules:
        rules_by_target.setdefault(rule["target"], []).append(rule)

    missing_leaves: list[str] = []
    visited: set[str] = set()
    queue: deque[str] = deque([target_doc])

    while queue:
        doc = queue.popleft()
        if doc in obtained or doc in visited:
            continue
        visited.add(doc)

        target_rules = rules_by_target.get(doc, [])
        if not target_rules:
            if doc not in missing_leaves:
                missing_leaves.append(doc)
            continue

        for rule in target_rules:
            for req in rule.get("requires", []):
                if req not in obtained:
                    req_rules = rules_by_target.get(req, [])
                    if not req_rules:
                        if req not in missing_leaves:
                            missing_leaves.append(req)
                    elif req not in visited:
                        queue.append(req)

    if missing_leaves:
        return missing_leaves

    return sorted(doc for doc in cycle_nodes if doc not in obtained)


def _compute_node_positions(
    nodes: list[str],
    graph: nx.DiGraph,
    owned_set: set[str],
    target_doc: str,
) -> dict[str, dict[str, int]]:
    """Compute clean, deterministic (x, y) coordinates for React Flow nodes."""
    layers: dict[str, int] = {}
    for node in nodes:
        if node in owned_set:
            layers[node] = 0
        elif node == target_doc:
            layers[node] = 3
        elif graph.in_degree(node) == 0:
            layers[node] = 0
        else:
            layers[node] = 1

    # Refine intermediate layers based on distance from layer-0 nodes
    for _ in range(len(nodes)):
        for u, v in graph.edges():
            if v != target_doc and u in layers and v in layers:
                if u not in owned_set and layers[v] <= layers[u] and layers[u] < 2:
                    layers[v] = layers[u] + 1

    grouped: dict[int, list[str]] = {}
    for node in nodes:
        grouped.setdefault(layers.get(node, 1), []).append(node)

    positions: dict[str, dict[str, int]] = {}
    for layer_idx, layer_nodes in sorted(grouped.items()):
        for row_idx, node in enumerate(layer_nodes):
            positions[node] = {
                "x": layer_idx * 280,
                "y": row_idx * 130,
            }
    return positions


def _normalize_solver_rules(rules: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """
    Accept both native solver rules (target/requires) and /api/extract rules
    (document/requires_all/alternatives), normalizing them into solver format.
    """
    normalized: list[dict[str, Any]] = []
    for idx, rule in enumerate(rules):
        if "target" in rule and "requires" in rule:
            normalized.append(rule)
            continue

        doc = str(rule.get("document", "")).strip()
        if not doc:
            continue

        source = rule.get("source_name") or rule.get("source") or "Custom Policy"
        page = rule.get("page_number") if rule.get("page_number") is not None else rule.get("page")
        requires_all = [str(d).strip() for d in rule.get("requires_all", []) if str(d).strip()]
        alternatives = rule.get("alternatives", [])
        exception_note = str(rule.get("exception_note", "")).strip()
        rule_status = str(rule.get("status") or "verified")

        if requires_all:
            normalized.append(
                {
                    "id": f"custom_{doc}_std_{idx}",
                    "target": doc,
                    "type": "standard",
                    "requires": requires_all,
                    "source": source,
                    "page": page,
                    "status": rule_status,
                    "condition": f"Requires {', '.join(requires_all)}",
                }
            )

        for alt_idx, alt_group in enumerate(alternatives):
            if not isinstance(alt_group, list):
                continue
            cleaned_alt = [str(d).strip() for d in alt_group if str(d).strip()]
            if cleaned_alt:
                normalized.append(
                    {
                        "id": f"custom_{doc}_alt_{idx}_{alt_idx}",
                        "target": doc,
                        "type": "exception",
                        "requires": cleaned_alt,
                        "source": source,
                        "page": page,
                        "status": rule_status,
                        "condition": exception_note
                        or f"OR alternative: requires {', '.join(cleaned_alt)}",
                    }
                )

    return normalized


def solve_roadmap(
    rules: list[dict[str, Any]],
    owned_docs: list[str],
    target_doc: str,
    documents_meta: dict[str, dict[str, Any]] | None = None,
    focus_doc: str | None = None,
) -> dict[str, Any]:
    """
    Detect dependency cycles and run a fixed-point reachability solver.
    - When focus_doc is None (Main View): graph_data renders ONLY target_doc and its
      immediate/direct prerequisites (depth=1), with has_sub_graph & sub_graph_has_loop metadata.
    - When focus_doc is set (Sub-Graph Drill-Down View): scopes solver and graph_data
      to focus_doc and its ancestors.
    """
    normalized_rules = _normalize_solver_rules(rules)
    raw_action_by_doc: dict[str, dict[str, str]] = {}
    for rule in rules:
        doc_key = str(rule.get("document") or rule.get("target") or "").strip()
        ai = rule.get("action_info")
        if doc_key and isinstance(ai, dict):
            raw_action_by_doc[doc_key] = {
                "portal_name": str(ai.get("portal_name", "")).strip(),
                "portal_url": str(ai.get("portal_url", "")).strip(),
                "estimated_fee": str(ai.get("estimated_fee", "")).strip(),
                "processing_time": str(ai.get("processing_time", "")).strip(),
            }

    is_focus_view = bool(focus_doc and focus_doc.strip())
    effective_target = focus_doc.strip() if is_focus_view else target_doc

    # Fallback safeguard in Main View: if target_doc has 0 rules targeting it,
    # match the closest rule target or the first rule's target so the graph is never a lone node.
    if not is_focus_view and normalized_rules:
        available_targets = [r["target"] for r in normalized_rules]
        if effective_target not in available_targets:
            matched_target = next(
                (
                    t
                    for t in available_targets
                    if effective_target in t or t in effective_target
                ),
                available_targets[0],
            )
            effective_target = matched_target

    full_graph = _build_dependency_graph(normalized_rules)
    if is_focus_view and effective_target in full_graph:
        ancestors = nx.ancestors(full_graph, effective_target) | {effective_target}
        active_rules = [r for r in normalized_rules if r["target"] in ancestors]
    else:
        active_rules = normalized_rules

    graph = _build_dependency_graph(active_rules)
    cycles_detected = [list(cycle) for cycle in nx.simple_cycles(graph)]
    cycle_nodes = {node for cycle in cycles_detected for node in cycle}
    cycle_edge_pairs = {
        (cycle[i], cycle[(i + 1) % len(cycle)])
        for cycle in cycles_detected
        if len(cycle) > 0
        for i in range(len(cycle))
    }

    owned_set = set(owned_docs)
    obtained = set(owned_docs)
    winning_rules: dict[str, dict[str, Any]] = {}
    discovery_order: list[str] = []

    # Fixed-point reachability solver
    changed = True
    while changed:
        changed = False
        for rule in active_rules:
            target = rule["target"]
            if target in obtained:
                continue
            reqs = rule.get("requires", [])
            if all(req in obtained for req in reqs):
                obtained.add(target)
                winning_rules[target] = rule
                discovery_order.append(target)
                changed = True

    reachable = effective_target in obtained

    # Build ordered steps: critical path if target is reachable, else all unlocked steps
    if reachable:
        step_docs = _collect_required_order(effective_target, owned_set, winning_rules)
    else:
        step_docs = discovery_order

    steps: list[dict[str, Any]] = []
    for idx, doc in enumerate(step_docs, start=1):
        rule = winning_rules[doc]
        meta = (documents_meta or {}).get(doc, {})
        steps.append(
            {
                "step": idx,
                "document": doc,
                "label": meta.get("label", doc.replace("_", " ").title()),
                "authority": meta.get("authority"),
                "requires": rule.get("requires", []),
                "winning_rule": {
                    "id": rule.get("id"),
                    "type": rule.get("type", "standard"),
                    "source": rule.get("source"),
                    "page": rule.get("page"),
                    "condition": rule.get("condition"),
                    "status": rule.get("status", "verified"),
                },
                "citation": f"{rule.get('source')}, p. {rule.get('page')}"
                if rule.get("page") is not None
                else rule.get("source"),
            }
        )

    blocked_by = (
        []
        if reachable
        else _compute_blocked_by(effective_target, obtained, active_rules, cycle_nodes)
    )

    # Precompute which docs have sub-rules and whether their sub-graph contains a cycle
    targets_with_rules = {r["target"] for r in active_rules}

    def _has_sub_loop(doc_id: str) -> bool:
        if doc_id in cycle_nodes:
            return True
        if doc_id in graph:
            return any(anc in cycle_nodes for anc in nx.ancestors(graph, doc_id))
        return False

    # Format React Flow nodes and edges
    all_nodes = list(graph.nodes())
    if effective_target not in all_nodes:
        all_nodes.append(effective_target)

    winning_edge_pairs = {
        (req, target)
        for target, rule in winning_rules.items()
        for req in rule.get("requires", [])
    }

    rf_edges: list[dict[str, Any]] = []
    for rule in active_rules:
        target = rule["target"]
        rule_id = rule.get("id", "")
        rule_type = rule.get("type", "standard")
        for req in rule.get("requires", []):
            is_winning = (
                winning_rules.get(target, {}).get("id") == rule_id
                and (req, target) in winning_edge_pairs
            )
            is_cycle = (req, target) in cycle_edge_pairs
            rf_edges.append(
                {
                    "id": f"{req}->{target}-{rule_id}",
                    "source": req,
                    "target": target,
                    "label": (
                        f"{rule.get('source')}, p. {rule.get('page')}"
                        if rule.get("page") is not None
                        else rule.get("source", "")
                    ),
                    "animated": is_winning or (is_cycle and not reachable),
                    "data": {
                        "rule_id": rule_id,
                        "rule_type": rule_type,
                        "source": rule.get("source"),
                        "page": rule.get("page"),
                        "condition": rule.get("condition"),
                        "status": rule.get("status", "verified"),
                        "is_winning_edge": is_winning,
                        "is_cycle": is_cycle,
                        "in_cycle": is_cycle,
                    },
                }
            )

    # Main View (focus_doc is None): depth = 1 (target_doc + immediate prerequisites only)
    is_main_view = not (focus_doc and focus_doc.strip())
    if is_main_view:
        rf_edges = [e for e in rf_edges if e["target"] == effective_target]
        direct_prereqs = [e["source"] for e in rf_edges]
        visible_nodes_order: list[str] = []
        for p in direct_prereqs:
            if p not in visible_nodes_order:
                visible_nodes_order.append(p)
        if effective_target not in visible_nodes_order:
            visible_nodes_order.append(effective_target)

        positions: dict[str, dict[str, int]] = {}
        prereq_list = [n for n in visible_nodes_order if n != effective_target]
        for idx, doc_id in enumerate(prereq_list):
            positions[doc_id] = {"x": 0, "y": idx * 130}
        mid_y = max(0, ((len(prereq_list) - 1) * 130) // 2) if prereq_list else 0
        positions[effective_target] = {"x": 340, "y": mid_y}
        nodes_to_render = visible_nodes_order
    else:
        nodes_to_render = all_nodes
        positions = _compute_node_positions(
            nodes_to_render, graph, owned_set, effective_target
        )

    rf_nodes: list[dict[str, Any]] = []
    for doc in nodes_to_render:
        if doc == effective_target:
            status = "goal"
        elif doc in owned_set:
            status = "owned"
        elif doc in obtained:
            status = "unlocked"
        elif doc in cycle_nodes:
            status = "loop_blocked"
        else:
            status = "blocked"

        is_missing = status in ("blocked", "loop_blocked")
        has_sub_graph = is_main_view and is_missing and (doc in targets_with_rules)
        sub_graph_has_loop = has_sub_graph and _has_sub_loop(doc)

        meta = (documents_meta or {}).get(doc, {})
        win_rule = winning_rules.get(doc)
        rf_nodes.append(
            {
                "id": doc,
                "type": "default",
                "position": positions.get(doc, {"x": 0, "y": 0}),
                "data": {
                    "label": meta.get("label", doc.replace("_", " ").title()),
                    "authority": meta.get("authority"),
                    "status": status,
                    "is_obtained": doc in obtained,
                    "is_owned": doc in owned_set,
                    "in_cycle": doc in cycle_nodes,
                    "has_sub_graph": has_sub_graph,
                    "sub_graph_has_loop": sub_graph_has_loop,
                    "action_info": _resolve_action_info(doc, raw_action_by_doc),
                    "winning_rule_id": win_rule.get("id") if win_rule else None,
                    "citation": (
                        f"{win_rule.get('source')}, p. {win_rule.get('page')}"
                        if win_rule and win_rule.get("page") is not None
                        else (win_rule.get("source") if win_rule else None)
                    ),
                },
            }
        )

    return {
        "reachable": reachable,
        "target_doc": effective_target,
        "focus_doc": focus_doc.strip() if focus_doc and focus_doc.strip() else None,
        "cycles_detected": cycles_detected,
        "steps": steps,
        "blocked_by": blocked_by,
        "graph_data": {
            "nodes": rf_nodes,
            "edges": rf_edges,
        },
    }

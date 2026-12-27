export type NodeStatus =
  | "owned"
  | "unlocked"
  | "loop_blocked"
  | "blocked"
  | "goal";

export interface WinningRuleInfo {
  id: string | null;
  type: "standard" | "exception";
  source: string | null;
  page: number | null;
  condition: string | null;
  status?: "verified" | "needs_review" | "ai_inferred";
}

export interface RoadmapStep {
  step: number;
  document: string;
  label: string;
  authority?: string | null;
  requires: string[];
  winning_rule: WinningRuleInfo;
  citation: string | null;
}

export interface ActionInfo {
  portal_name: string;
  portal_url: string;
  estimated_fee: string;
  processing_time: string;
}

export interface GraphNodeData {
  label: string;
  authority?: string | null;
  status: NodeStatus;
  is_obtained: boolean;
  is_owned?: boolean;
  in_cycle: boolean;
  has_sub_graph?: boolean;
  sub_graph_has_loop?: boolean;
  winning_rule_id: string | null;
  citation: string | null;
  action_info?: ActionInfo;
  is_exception_exit?: boolean;
  onDrillDown?: (nodeId: string) => void;
}

export interface GraphEdgeData {
  rule_id: string;
  rule_type: "standard" | "exception";
  source: string | null;
  page: number | null;
  condition: string | null;
  status?: "verified" | "needs_review" | "ai_inferred";
  is_winning_edge: boolean;
  is_cycle?: boolean;
  in_cycle: boolean;
}

export interface GraphNodePayload {
  id: string;
  type: string;
  position: { x: number; y: number };
  data: GraphNodeData;
}

export interface GraphEdgePayload {
  id: string;
  source: string;
  target: string;
  label?: string;
  animated?: boolean;
  data: GraphEdgeData;
}

export interface EligibilityInfo {
  eligible: boolean;
  min_age?: number | null;
  reason: string;
  source?: string;
}

export interface AutoRulesPayload {
  target_doc: string;
  eligibility?: EligibilityInfo;
  rules: ExtractedRule[];
  discovered_docs: { id: string; label: string }[];
  tokens_used: number;
  cached?: boolean;
  fallback?: boolean;
}

export interface SolveResult {
  reachable: boolean;
  target_doc: string;
  focus_doc?: string | null;
  eligibility?: EligibilityInfo;
  cycles_detected: string[][];
  steps: RoadmapStep[];
  blocked_by: string[];
  auto_rules?: AutoRulesPayload;
  graph_data: {
    nodes: GraphNodePayload[];
    edges: GraphEdgePayload[];
  };
}

export interface WsEvent {
  type: "log" | "status" | "result";
  step: string;
  message: string;
  source: string | null;
  timestamp: string;
  payload: unknown;
}

export interface ExtractedRule {
  document: string;
  requires_all: string[];
  alternatives: string[][];
  exception_note: string;
  source_name: string;
  page_number: number;
  confidence: number;
  status: "verified" | "needs_review" | "ai_inferred";
  action_info?: ActionInfo;
}

export interface ExtractResponse {
  rules: ExtractedRule[];
  tokens_used: number;
  cached?: boolean;
  pages_processed?: number;
  source_name?: string;
  error?: string;
  error_code?: string;
}

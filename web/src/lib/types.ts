export interface CandidateToken {
  token_id: number;
  text: string;
  prob: number;     // post-temperature / post-top_k probability
  raw_prob: number; // pre-temperature softmax probability (T=1.0)
  logprob: number;
}

export interface StreamToken {
  index: number;
  token_id: number;
  text: string;
  prob: number;
  raw_prob: number;
  logprob: number;
  entropy: number;
  top5: CandidateToken[];
  prefix_token_ids: number[];
}

export interface Branch {
  id: string;
  parentId: string | null;
  branchPointIndex: number | null; // index in parent where alternative was chosen
  label: string;
  promptText: string;
  temperature: number;
  topK: number;
  tokens: StreamToken[];
  finishReason?: string;
  elapsedS?: number;
  tokPerS?: number;
}

export interface ModelMeta {
  name: string;
  is_logistics_product: boolean;
  notice: string;
  lab_model_loaded?: boolean;
  third_party_model_used: boolean;
  source_repo: string;
  source_commit: string;
  source_license: string;
  model_tag: string;
  model_step: number;
  checkpoint_sha256: string;
  param_count: number;
  vocab_size: number;
  max_seq_len: number;
  compute_dtype: string;
  device: string;
  val_bpb: number | null;
  limits: string[];
  datasets: { name: string; license: string; role: string }[];
}

export type ChatPhase = "empty" | "loading" | "queued" | "streaming" | "stopped" | "error" | "done";

export interface User {
  id: string;
  email: string;
  created_at?: string;
}

export interface DocumentItem {
  id: string;
  user_id: string;
  filename: string;
  file_hash: string;
  mime_type: string;
  file_size: number;
  status: "pending" | "processing" | "ready" | "deleting" | "failed" | string;
  error_message?: string;
  summary: string;
  page_count: number;
  chunk_count: number;
  created_at: string;
}

export interface UploadResult {
  document: DocumentItem;
  deduplicated: boolean;
}

export interface Citation {
  document_id: string;
  filename: string;
  page: number;
  snippet: string;
}

export interface ChatSession {
  id: string;
  user_id: string;
  title: string;
  summary: string;
  summary_up_to_message_id: number;
  document_ids: string[];
  updated_at: string;
  created_at: string;
}

export interface ChatMessage {
  id: number;
  session_id: string;
  role: "user" | "assistant";
  content: string;
  citations: Citation[];
  token_count: number;
  prompt_tokens: number;
  completion_tokens: number;
  model_name: string;
  created_at: string;
  intent?: "qa_specific" | "summarize_doc" | "follow_up_only";
  isStreaming?: boolean;
}

export interface ChatSessionWithMessages {
  session: ChatSession;
  messages: ChatMessage[];
}

export interface StreamCallbacks {
  onMeta?: (meta: {
    session_id: string;
    intent: "qa_specific" | "summarize_doc" | "follow_up_only";
    standalone_query: string;
  }) => void;
  onCitations?: (citations: Citation[]) => void;
  onToken?: (text: string) => void;
  onDone?: (payload: {
    message_id: number;
    session_id: string;
    prompt_tokens: number;
    completion_tokens: number;
  }) => void;
}

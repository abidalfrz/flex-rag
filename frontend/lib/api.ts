import type {
  ChatSession,
  ChatSessionWithMessages,
  DocumentItem,
  StreamCallbacks,
  UploadResult,
  User,
} from "./types";

const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8080"
).replace(/\/$/, "");

export class ApiError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function requestJson<T>(
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const headers = new Headers(init.headers);
  if (!(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });

  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body?.error === "string" && body.error.trim()) {
        message = body.error;
      }
    } catch {
      // Ignore non-JSON error body
    }
    throw new ApiError(response.status, message);
  }

  return (await response.json()) as T;
}

export const api = {
  // Auth (HttpOnly cookie managed by Go backend)
  me: () => requestJson<User>("/api/auth/me"),

  register: (email: string, password: string) =>
    requestJson<{ user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  login: (email: string, password: string) =>
    requestJson<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    }),

  logout: () =>
    requestJson<{ status: string }>("/api/auth/logout", {
      method: "POST",
    }),

  // Documents
  listDocuments: () => requestJson<DocumentItem[]>("/api/documents"),

  uploadDocument: (file: File) => {
    const formData = new FormData();
    formData.append("file", file);
    return requestJson<UploadResult>("/api/documents", {
      method: "POST",
      body: formData,
    });
  },

  deleteDocument: (documentId: string) =>
    requestJson<{ status: string; document_id: string }>(
      `/api/documents/${encodeURIComponent(documentId)}`,
      { method: "DELETE" }
    ),

  // Chat Sessions
  listSessions: () => requestJson<ChatSession[]>("/api/chats"),

  createSession: (title: string, documentIds: string[]) =>
    requestJson<ChatSession>("/api/chats", {
      method: "POST",
      body: JSON.stringify({ title, document_ids: documentIds }),
    }),

  getSessionMessages: (sessionId: string) =>
    requestJson<ChatSessionWithMessages>(
      `/api/chats/${encodeURIComponent(sessionId)}/messages`
    ),

  updateSessionDocuments: (sessionId: string, documentIds: string[]) =>
    requestJson<{ session_id: string; document_ids: string[] }>(
      `/api/chats/${encodeURIComponent(sessionId)}/documents`,
      {
        method: "PATCH",
        body: JSON.stringify({ document_ids: documentIds }),
      }
    ),

  deleteSession: (sessionId: string) =>
    requestJson<{ status: string; session_id: string }>(
      `/api/chats/${encodeURIComponent(sessionId)}`,
      { method: "DELETE" }
    ),

  // SSE Streaming Chat
  streamMessage: async (
    sessionId: string,
    question: string,
    documentIds: string[] | undefined,
    callbacks: StreamCallbacks,
    signal?: AbortSignal
  ) => {
    const response = await fetch(
      `${API_BASE}/api/chats/${encodeURIComponent(sessionId)}/messages`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        credentials: "include",
        body: JSON.stringify({
          question,
          document_ids: documentIds && documentIds.length > 0 ? documentIds : undefined,
        }),
        signal,
      }
    );

    if (!response.ok) {
      let message = `Unable to send message (${response.status})`;
      try {
        const body = await response.json();
        if (typeof body?.error === "string") {
          message = body.error;
        }
      } catch {
        // Ignore non-JSON error body
      }
      throw new ApiError(response.status, message);
    }

    const reader = response.body?.getReader();
    if (!reader) {
      throw new Error("Streaming response body is unavailable.");
    }

    const decoder = new TextDecoder();
    let buffer = "";

    const dispatchBlock = (block: string) => {
      let eventName = "";
      const dataLines: string[] = [];

      for (const rawLine of block.split(/\r?\n/)) {
        if (rawLine.startsWith("event:")) {
          eventName = rawLine.slice(6).trim();
        } else if (rawLine.startsWith("data:")) {
          dataLines.push(rawLine.slice(5).trim());
        }
      }

      if (!eventName || dataLines.length === 0) {
        return;
      }

      try {
        const parsed = JSON.parse(dataLines.join("\n"));
        if (eventName === "meta") {
          callbacks.onMeta?.(parsed);
        } else if (eventName === "citations") {
          callbacks.onCitations?.(parsed);
        } else if (eventName === "token" && typeof parsed?.text === "string") {
          callbacks.onToken?.(parsed.text);
        } else if (eventName === "done") {
          callbacks.onDone?.(parsed);
        }
      } catch {
        // Ignore malformed partial SSE frames
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) {
        break;
      }
      buffer += decoder.decode(value, { stream: true });
      const parts = buffer.split(/\r?\n\r?\n/);
      buffer = parts.pop() || "";

      for (const block of parts) {
        if (block.trim()) {
          dispatchBlock(block);
        }
      }
    }

    if (buffer.trim()) {
      dispatchBlock(buffer);
    }
  },
};

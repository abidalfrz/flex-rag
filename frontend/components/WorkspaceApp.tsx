"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowUp, Brain, Menu, Square } from "lucide-react";

import { api, ApiError } from "@/lib/api";
import type { ChatMessage, ChatSession, DocumentItem, User } from "@/lib/types";
import { AuthView } from "./AuthView";
import { ChatMessageBubble } from "./ChatMessageBubble";
import { ConfirmDialog } from "./ConfirmDialog";
import { Sidebar } from "./Sidebar";

gsap.registerPlugin(useGSAP);

const QUICK_PROMPTS = [
  "Summarize the uploaded document",
  "List the key requirements and deadlines",
  "What are the evaluation criteria?",
];

export function WorkspaceApp() {
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<User | null>(null);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [activeSession, setActiveSession] = useState<ChatSession | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [selectedDocIds, setSelectedDocIds] = useState<string[]>([]);

  const [question, setQuestion] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);

  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<DocumentItem | null>(null);
  const [pendingDeleteSession, setPendingDeleteSession] = useState<ChatSession | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const tempIdRef = useRef(-1);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const emptyStateRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const announceStatus = useCallback((text: string) => {
    setStatusMessage(text);
    window.setTimeout(() => {
      setStatusMessage((current) => (current === text ? "" : current));
    }, 4500);
  }, []);

  const loadWorkspaceData = useCallback(async () => {
    const [docs, chatSessions] = await Promise.all([
      api.listDocuments(),
      api.listSessions(),
    ]);
    setDocuments(docs);
    setSessions(chatSessions);
  }, []);

  useEffect(() => {
    let active = true;
    api
      .me()
      .then(async (currentUser) => {
        if (!active) {
          return;
        }
        setUser(currentUser);
        await loadWorkspaceData();
      })
      .catch(() => {
        if (active) {
          setUser(null);
        }
      })
      .finally(() => {
        if (active) {
          setAuthLoading(false);
        }
      });

    return () => {
      active = false;
    };
  }, [loadWorkspaceData]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  useGSAP(
    () => {
      if (!emptyStateRef.current || messages.length > 0) {
        return;
      }
      const mm = gsap.matchMedia();
      mm.add(
        { reduceMotion: "(prefers-reduced-motion: reduce)" },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          gsap.from(".empty-reveal", {
            autoAlpha: 0,
            y: reduceMotion ? 0 : 12,
            duration: reduceMotion ? 0.12 : 0.3,
            stagger: reduceMotion ? 0 : 0.07,
            ease: "power2.out",
            clearProps: "transform",
          });
        }
      );
      return () => mm.revert();
    },
    { scope: emptyStateRef, dependencies: [messages.length, user?.id] }
  );

  const handleAuthenticated = async (authenticatedUser: User) => {
    setUser(authenticatedUser);
    setErrorMessage("");
    try {
      await loadWorkspaceData();
    } catch {
      setErrorMessage("Signed in, but unable to load workspace data. Refresh to try again.");
    }
  };

  const handleLogout = async () => {
    abortRef.current?.abort();
    try {
      await api.logout();
    } finally {
      setUser(null);
      setDocuments([]);
      setSessions([]);
      setActiveSession(null);
      setMessages([]);
      setSelectedDocIds([]);
    }
  };

  const handleSelectSession = async (sessionId: string) => {
    setErrorMessage("");
    setMemoryOpen(false);
    try {
      const detail = await api.getSessionMessages(sessionId);
      setActiveSession(detail.session);
      setMessages(detail.messages);
      setSelectedDocIds(detail.session.document_ids || []);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Unable to load conversation."
      );
    }
  };

  const handleNewChat = () => {
    abortRef.current?.abort();
    setIsStreaming(false);
    setActiveSession(null);
    setMessages([]);
    setMemoryOpen(false);
    setErrorMessage("");
    textareaRef.current?.focus();
  };

  const handleUploadFile = async (file: File) => {
    setErrorMessage("");
    setIsUploading(true);
    try {
      const result = await api.uploadDocument(file);
      const docs = await api.listDocuments();
      setDocuments(docs);
      if (result.deduplicated) {
        announceStatus(`"${result.document.filename}" is already indexed.`);
      } else {
        announceStatus(
          `Indexed "${result.document.filename}" (${result.document.page_count} ${
            result.document.page_count === 1 ? "page" : "pages"
          }).`
        );
      }
      if (!selectedDocIds.includes(result.document.id)) {
        const nextScoped = [...selectedDocIds, result.document.id];
        setSelectedDocIds(nextScoped);
        if (activeSession) {
          await api.updateSessionDocuments(activeSession.id, nextScoped);
        }
      }
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError
          ? error.message
          : "Unable to upload document. Check file size and backend connection."
      );
    } finally {
      setIsUploading(false);
    }
  };

  const handleToggleDocScope = async (docId: string) => {
    const nextIds = selectedDocIds.includes(docId)
      ? selectedDocIds.filter((id) => id !== docId)
      : [...selectedDocIds, docId];

    setSelectedDocIds(nextIds);
    if (activeSession) {
      try {
        await api.updateSessionDocuments(activeSession.id, nextIds);
      } catch {
        setErrorMessage("Unable to update document scope.");
      }
    }
  };

  const confirmDeleteDoc = async () => {
    if (!pendingDeleteDoc) {
      return;
    }
    setIsDeleting(true);
    setErrorMessage("");
    try {
      await api.deleteDocument(pendingDeleteDoc.id);
      setDocuments((prev) => prev.filter((item) => item.id !== pendingDeleteDoc.id));
      setSelectedDocIds((prev) => prev.filter((id) => id !== pendingDeleteDoc.id));
      announceStatus(`Deleted "${pendingDeleteDoc.filename}".`);
      setPendingDeleteDoc(null);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Unable to delete document."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const confirmDeleteSession = async () => {
    if (!pendingDeleteSession) {
      return;
    }
    setIsDeleting(true);
    setErrorMessage("");
    try {
      await api.deleteSession(pendingDeleteSession.id);
      setSessions((prev) => prev.filter((item) => item.id !== pendingDeleteSession.id));
      if (activeSession?.id === pendingDeleteSession.id) {
        setActiveSession(null);
        setMessages([]);
      }
      announceStatus("Conversation deleted.");
      setPendingDeleteSession(null);
    } catch (error) {
      setErrorMessage(
        error instanceof ApiError ? error.message : "Unable to delete conversation."
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const sendQuestion = async (rawQuestion: string) => {
    const trimmed = rawQuestion.trim();
    if (!trimmed || isStreaming) {
      return;
    }

    setErrorMessage("");
    setQuestion("");
    setIsStreaming(true);

    let sessionToUse = activeSession;
    try {
      if (!sessionToUse) {
        sessionToUse = await api.createSession(trimmed.slice(0, 70), selectedDocIds);
        setActiveSession(sessionToUse);
        setSessions((prev) => [sessionToUse!, ...prev]);
      }

      const tempUserId = tempIdRef.current--;
      const tempAssistantId = tempIdRef.current--;

      const optimisticUser: ChatMessage = {
        id: tempUserId,
        session_id: sessionToUse.id,
        role: "user",
        content: trimmed,
        citations: [],
        token_count: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        model_name: "",
        created_at: new Date().toISOString(),
      };

      const optimisticAssistant: ChatMessage = {
        id: tempAssistantId,
        session_id: sessionToUse.id,
        role: "assistant",
        content: "",
        citations: [],
        token_count: 0,
        prompt_tokens: 0,
        completion_tokens: 0,
        model_name: "",
        created_at: new Date().toISOString(),
        isStreaming: true,
      };

      setMessages((prev) => [...prev, optimisticUser, optimisticAssistant]);

      const controller = new AbortController();
      abortRef.current = controller;

      await api.streamMessage(
        sessionToUse.id,
        trimmed,
        selectedDocIds,
        {
          onMeta: (meta) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === tempAssistantId ? { ...msg, intent: meta.intent } : msg
              )
            );
          },
          onCitations: (citations) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === tempAssistantId ? { ...msg, citations } : msg
              )
            );
          },
          onToken: (tokenText) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === tempAssistantId
                  ? { ...msg, content: msg.content + tokenText }
                  : msg
              )
            );
          },
          onDone: (done) => {
            setMessages((prev) =>
              prev.map((msg) =>
                msg.id === tempAssistantId
                  ? {
                      ...msg,
                      id: done.message_id || tempAssistantId,
                      prompt_tokens: done.prompt_tokens,
                      completion_tokens: done.completion_tokens,
                      isStreaming: false,
                    }
                  : msg
              )
            );
          },
        },
        controller.signal
      );

      const updatedSessions = await api.listSessions();
      setSessions(updatedSessions);
      const refreshedActive = updatedSessions.find((s) => s.id === sessionToUse?.id);
      if (refreshedActive) {
        setActiveSession(refreshedActive);
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") {
        setMessages((prev) =>
          prev.map((msg) => (msg.isStreaming ? { ...msg, isStreaming: false } : msg))
        );
        announceStatus("Response stopped.");
      } else {
        setMessages((prev) => prev.filter((msg) => !msg.isStreaming || msg.content.length > 0));
        setErrorMessage(
          error instanceof ApiError
            ? error.message
            : "Unable to complete response. Check backend and AI service."
        );
      }
    } finally {
      abortRef.current = null;
      setIsStreaming(false);
    }
  };

  if (authLoading) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-[var(--color-bg-canvas)]">
        <p className="text-sm text-[var(--color-text-secondary)]">Loading…</p>
      </div>
    );
  }

  if (!user) {
    return <AuthView onAuthenticated={handleAuthenticated} />;
  }

  const scopedDocs = documents.filter((doc) => selectedDocIds.includes(doc.id));

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[var(--color-bg-canvas)]">
      <div role="status" aria-live="polite" className="sr-only">
        {statusMessage}
      </div>

      <Sidebar
        user={user}
        documents={documents}
        sessions={sessions}
        activeSessionId={activeSession?.id ?? null}
        selectedDocIds={selectedDocIds}
        isUploading={isUploading}
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
        onUploadFile={handleUploadFile}
        onToggleDocScope={handleToggleDocScope}
        onRequestDeleteDoc={setPendingDeleteDoc}
        onSelectSession={handleSelectSession}
        onNewChat={handleNewChat}
        onRequestDeleteSession={setPendingDeleteSession}
        onLogout={handleLogout}
      />

      <main
        id="main-content"
        className="flex min-w-0 flex-1 flex-col bg-[var(--color-bg-canvas)]"
      >
        <header className="sticky top-0 z-20 flex items-center justify-between gap-3 border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileSidebarOpen(true)}
              aria-label="Open sidebar"
              className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] lg:hidden"
            >
              <Menu aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            </button>
            <div className="min-w-0">
              <h1 className="truncate text-sm font-semibold text-[var(--color-text-primary)]">
                {activeSession ? activeSession.title : "New chat"}
              </h1>
              {scopedDocs.length > 0 && (
                <p className="truncate font-mono text-[11px] text-[var(--color-text-muted)]">
                  {scopedDocs.map((d) => d.filename).join(", ")}
                </p>
              )}
            </div>
          </div>

          {activeSession?.summary && (
            <button
              type="button"
              onClick={() => setMemoryOpen((prev) => !prev)}
              aria-expanded={memoryOpen}
              className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-accent-text)]"
            >
              <Brain aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              Memory
            </button>
          )}
        </header>

        {memoryOpen && activeSession?.summary && (
          <div className="border-b border-[var(--color-border-subtle)] bg-[var(--color-bg-subtle)] px-4 py-3 sm:px-6">
            <div className="mx-auto max-w-3xl">
              <p className="text-xs font-semibold text-[var(--color-text-primary)]">
                Conversation summary
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[var(--color-text-secondary)] text-pretty">
                {activeSession.summary}
              </p>
            </div>
          </div>
        )}

        {(statusMessage || errorMessage) && (
          <div className="px-4 pt-3 sm:px-6">
            <div className="mx-auto max-w-3xl space-y-2">
              {errorMessage && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-3 rounded-lg border border-[var(--color-danger-solid)]/30 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-xs text-[var(--color-danger-text)]"
                >
                  <span>{errorMessage}</span>
                  <button
                    type="button"
                    onClick={() => setErrorMessage("")}
                    aria-label="Dismiss error"
                    className="shrink-0 underline underline-offset-2"
                  >
                    Dismiss
                  </button>
                </div>
              )}
              {statusMessage && (
                <div className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-xs text-[var(--color-text-secondary)]">
                  {statusMessage}
                </div>
              )}
            </div>
          </div>
        )}

        <div
          className="flex-1 overflow-y-auto px-4 py-6 sm:px-6"
          style={{ scrollPaddingBlockStart: "4rem" }}
        >
          <div className="mx-auto max-w-3xl">
            {messages.length === 0 ? (
              <div ref={emptyStateRef} className="py-16 sm:py-24">
                <h2 className="empty-reveal heading-display text-3xl font-bold text-[var(--color-text-primary)] sm:text-4xl">
                  Ask your documents.
                </h2>
                <p className="empty-reveal mt-2 text-sm text-[var(--color-text-secondary)]">
                  {documents.length === 0
                    ? "Upload a PDF, DOCX, or TXT file in the sidebar to start."
                    : "Select specific files in the sidebar or search all uploaded documents."}
                </p>

                <div className="empty-reveal mt-6 flex flex-wrap gap-2">
                  {QUICK_PROMPTS.map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => void sendQuestion(promptText)}
                      className="btn-press rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-3.5 py-2 text-start text-xs font-medium text-[var(--color-text-secondary)] hover:border-[var(--color-border-strong)] hover:text-[var(--color-text-primary)]"
                    >
                      {promptText}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {messages.map((message) => (
                  <ChatMessageBubble
                    key={message.id}
                    message={message}
                    onCopied={() => announceStatus("Copied to clipboard.")}
                  />
                ))}
                <div ref={messagesEndRef} />
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-[var(--color-border-subtle)] bg-[var(--color-bg-canvas)] px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:px-6">
          <form
            onSubmit={(event) => {
              event.preventDefault();
              void sendQuestion(question);
            }}
            className="mx-auto max-w-3xl"
          >
            <div className="flex items-end gap-2 rounded-xl border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] p-2 focus-within:border-[var(--color-focus-ring)]">
              <label htmlFor="chat-composer" className="sr-only">
                Ask a question
              </label>
              <textarea
                ref={textareaRef}
                id="chat-composer"
                name="question"
                rows={1}
                value={question}
                onChange={(event) => setQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void sendQuestion(question);
                  }
                }}
                placeholder="Ask a question…"
                className="max-h-36 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-2.5 py-2 text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)] focus:outline-none"
              />

              {isStreaming ? (
                <button
                  type="button"
                  onClick={() => abortRef.current?.abort()}
                  aria-label="Stop generating"
                  className="btn-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-danger-solid)] px-3.5 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-danger-solid-hover)]"
                >
                  <Square aria-hidden="true" className="h-3.5 w-3.5 fill-current" />
                  Stop
                </button>
              ) : (
                <button
                  type="submit"
                  disabled={!question.trim()}
                  aria-label="Send message"
                  className="btn-press inline-flex h-10 shrink-0 items-center gap-1.5 rounded-lg bg-[var(--color-accent-solid)] px-4 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-45"
                >
                  <ArrowUp aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                  Send
                </button>
              )}
            </div>
          </form>
        </div>
      </main>

      <ConfirmDialog
        open={Boolean(pendingDeleteDoc)}
        title={pendingDeleteDoc ? `Delete "${pendingDeleteDoc.filename}"?` : "Delete document?"}
        description="This permanently removes the file, indexed chunks, and Pinecone vectors."
        confirmLabel="Delete document"
        isBusy={isDeleting}
        onConfirm={() => void confirmDeleteDoc()}
        onCancel={() => setPendingDeleteDoc(null)}
      />

      <ConfirmDialog
        open={Boolean(pendingDeleteSession)}
        title="Delete conversation?"
        description="All messages and summary in this thread will be removed. Your documents stay untouched."
        confirmLabel="Delete conversation"
        isBusy={isDeleting}
        onConfirm={() => void confirmDeleteSession()}
        onCancel={() => setPendingDeleteSession(null)}
      />
    </div>
  );
}

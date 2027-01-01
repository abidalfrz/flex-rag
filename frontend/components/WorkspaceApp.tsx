"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ArrowUp, Brain, Check, FileText, Loader2, Menu, Plus, Square, X } from "lucide-react";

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
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [isStreaming, setIsStreaming] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);
  const [memoryOpen, setMemoryOpen] = useState(false);

  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [mentionRange, setMentionRange] = useState<{ start: number; end: number } | null>(null);
  const [mentionIndex, setMentionIndex] = useState(0);

  const [statusMessage, setStatusMessage] = useState("");
  const [errorMessage, setErrorMessage] = useState("");

  const [pendingDeleteDoc, setPendingDeleteDoc] = useState<DocumentItem | null>(null);
  const [pendingDeleteSession, setPendingDeleteSession] = useState<ChatSession | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const tempIdRef = useRef(-1);
  const fileInputRef = useRef<HTMLInputElement>(null);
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

  const handleAttachDocScope = async (docId: string) => {
    if (selectedDocIds.includes(docId)) {
      return;
    }
    const nextIds = [...selectedDocIds, docId];
    setSelectedDocIds(nextIds);
    if (activeSession) {
      try {
        await api.updateSessionDocuments(activeSession.id, nextIds);
      } catch {
        setErrorMessage("Unable to update document scope.");
      }
    }
  };

  const handleRemoveDocScope = async (docId: string) => {
    const nextIds = selectedDocIds.filter((id) => id !== docId);
    setSelectedDocIds(nextIds);
    if (activeSession) {
      try {
        await api.updateSessionDocuments(activeSession.id, nextIds);
      } catch {
        setErrorMessage("Unable to update document scope.");
      }
    }
  };

  const handleQuestionChange = (event: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = event.target.value;
    const cursor = event.target.selectionStart ?? value.length;
    setQuestion(value);

    const beforeCursor = value.slice(0, cursor);
    const match = beforeCursor.match(/(?:^|\s)@([^\s]*)$/);
    if (match) {
      const tokenStart = cursor - match[1].length - 1;
      setMentionQuery(match[1]);
      setMentionRange({ start: tokenStart, end: cursor });
      setMentionIndex(0);
    } else {
      setMentionQuery(null);
      setMentionRange(null);
    }
  };

  const handleSelectMention = (doc: DocumentItem) => {
    if (mentionRange) {
      const before = question.slice(0, mentionRange.start);
      const after = question.slice(mentionRange.end).replace(/^\s+/, "");
      const joined = `${before}${after}`;
      setQuestion(joined);
    }
    setMentionQuery(null);
    setMentionRange(null);
    setMentionIndex(0);
    void handleAttachDocScope(doc.id);
    requestAnimationFrame(() => {
      textareaRef.current?.focus();
    });
  };

  const handleComposerFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleUploadFile(file);
      event.target.value = "";
    }
  };

  const handleComposerDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDraggingFile(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleUploadFile(file);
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
  const readyDocs = documents.filter((doc) => doc.status === "ready");
  const mentionOpen = mentionQuery !== null;
  const mentionDocs = mentionOpen
    ? readyDocs.filter((doc) =>
        doc.filename.toLowerCase().includes(mentionQuery.toLowerCase())
      )
    : [];
  const safeMentionIndex =
    mentionDocs.length > 0 ? Math.min(mentionIndex, mentionDocs.length - 1) : 0;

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
        mobileOpen={mobileSidebarOpen}
        onCloseMobile={() => setMobileSidebarOpen(false)}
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
                <p className="empty-reveal mt-2 text-sm text-[var(--color-text-secondary)]/60">
                  {documents.length === 0
                    ? "Click + below to upload a PDF, DOCX, or TXT file."
                    : "Type @ in the prompt to focus specific files, or ask across all uploaded documents."}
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
            className="relative mx-auto max-w-3xl"
          >
            {mentionOpen && (
              <div
                role="listbox"
                aria-label="Mention a document"
                className="surface-elevated absolute right-0 bottom-full left-0 z-30 mb-2 max-h-56 overflow-y-auto rounded-xl p-1.5"
              >
                {mentionDocs.length === 0 ? (
                  <div className="flex items-center justify-between gap-2 px-3 py-2 text-xs text-[var(--color-text-muted)]">
                    <span>
                      {readyDocs.length === 0
                        ? "No uploaded documents yet."
                        : `No matching document for "@${mentionQuery}".`}
                    </span>
                    {readyDocs.length === 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setMentionQuery(null);
                          setMentionRange(null);
                          fileInputRef.current?.click();
                        }}
                        className="btn-press shrink-0 font-medium text-[var(--color-accent-text)] hover:underline"
                      >
                        Upload file
                      </button>
                    )}
                  </div>
                ) : (
                  mentionDocs.map((doc, idx) => {
                    const isHighlighted = idx === safeMentionIndex;
                    const isAttached = selectedDocIds.includes(doc.id);
                    return (
                      <button
                        key={doc.id}
                        type="button"
                        role="option"
                        aria-selected={isHighlighted}
                        onMouseEnter={() => setMentionIndex(idx)}
                        onMouseDown={(event) => {
                          event.preventDefault();
                          handleSelectMention(doc);
                        }}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2 text-start text-xs transition-colors duration-100 ${
                          isHighlighted
                            ? "bg-[var(--color-bg-selected)] text-[var(--color-accent-text)]"
                            : "text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          <FileText
                            aria-hidden="true"
                            className="h-3.5 w-3.5 shrink-0 opacity-75"
                            strokeWidth={1.75}
                          />
                          <span className="truncate font-medium">@{doc.filename}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-2 font-mono text-[11px] text-[var(--color-text-muted)]">
                          <span>
                            {doc.page_count} {doc.page_count === 1 ? "page" : "pages"}
                          </span>
                          {isAttached && (
                            <Check
                              aria-label="Already active"
                              className="h-3.5 w-3.5 text-[var(--color-accent-text)]"
                              strokeWidth={2}
                            />
                          )}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            )}

            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDraggingFile(true);
              }}
              onDragLeave={() => setIsDraggingFile(false)}
              onDrop={handleComposerDrop}
              className={`rounded-xl border bg-[var(--color-bg-surface)] p-2 transition-[border-color,background-color] duration-150 focus-within:border-[var(--color-focus-ring)] ${
                isDraggingFile
                  ? "border-[var(--color-accent-solid)] bg-[var(--color-accent-soft)]/40"
                  : "border-[var(--color-border-input)]"
              }`}
            >
              {(scopedDocs.length > 0 || isUploading) && (
                <div className="mb-1.5 flex flex-wrap items-center gap-1.5 px-1">
                  {scopedDocs.map((doc) => (
                    <span
                      key={doc.id}
                      className="inline-flex max-w-full items-center gap-1 rounded-md border border-[var(--color-accent-border)] bg-[var(--color-accent-soft)] py-0.5 ps-2 pe-1 font-mono text-[11px] font-medium text-[var(--color-accent-text)]"
                    >
                      <span className="truncate">@{doc.filename}</span>
                      <button
                        type="button"
                        onClick={() => void handleRemoveDocScope(doc.id)}
                        aria-label={`Remove ${doc.filename} from context`}
                        className="btn-press inline-flex h-4 w-4 shrink-0 items-center justify-center rounded hover:bg-[var(--color-accent-border)]/50"
                      >
                        <X aria-hidden="true" className="h-3 w-3" strokeWidth={2} />
                      </button>
                    </span>
                  ))}
                  {isUploading && (
                    <span className="inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-subtle)] px-2 py-0.5 text-[11px] text-[var(--color-text-secondary)]">
                      <Loader2 aria-hidden="true" className="h-3 w-3 animate-spin" />
                      Uploading…
                    </span>
                  )}
                </div>
              )}

              <div className="flex items-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,.docx,.txt,.md"
                  onChange={handleComposerFileChange}
                  className="sr-only"
                  aria-label="Upload document"
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Upload document"
                  title="Upload document (PDF, DOCX, TXT, MD)"
                  className="btn-press inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)] disabled:opacity-50"
                >
                  {isUploading ? (
                    <Loader2 aria-hidden="true" className="h-4 w-4 animate-spin" />
                  ) : (
                    <Plus aria-hidden="true" className="h-4 w-4" strokeWidth={2} />
                  )}
                </button>

                <label htmlFor="chat-composer" className="sr-only">
                  Ask a question
                </label>
                <textarea
                  ref={textareaRef}
                  id="chat-composer"
                  name="question"
                  rows={1}
                  value={question}
                  onChange={handleQuestionChange}
                  onKeyDown={(event) => {
                    if (mentionOpen) {
                      if (event.key === "ArrowDown" && mentionDocs.length > 0) {
                        event.preventDefault();
                        setMentionIndex((prev) => (prev + 1) % mentionDocs.length);
                        return;
                      }
                      if (event.key === "ArrowUp" && mentionDocs.length > 0) {
                        event.preventDefault();
                        setMentionIndex((prev) =>
                          prev <= 0 ? mentionDocs.length - 1 : prev - 1
                        );
                        return;
                      }
                      if (
                        (event.key === "Enter" || event.key === "Tab") &&
                        mentionDocs.length > 0
                      ) {
                        event.preventDefault();
                        handleSelectMention(mentionDocs[safeMentionIndex]);
                        return;
                      }
                      if (event.key === "Escape") {
                        event.preventDefault();
                        setMentionQuery(null);
                        setMentionRange(null);
                        return;
                      }
                    }

                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();
                      void sendQuestion(question);
                    }
                  }}
                  placeholder="Ask a question, or type @ to mention a document…"
                  className="max-h-36 min-h-[40px] min-w-0 flex-1 resize-none bg-transparent px-2 py-2 text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]/30 focus:outline-none"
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

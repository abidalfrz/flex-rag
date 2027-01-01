"use client";

import { useRef, useState } from "react";
import {
  CheckCircle2,
  ChevronDown,
  Clock,
  FileText,
  LogOut,
  MessageSquare,
  Plus,
  Trash2,
  Upload,
  X,
  XCircle,
} from "lucide-react";

import type { ChatSession, DocumentItem, User } from "@/lib/types";
import { FlexRagLogo } from "./FlexRagLogo";
import { ThemeToggle } from "./ThemeToggle";

interface SidebarProps {
  user: User;
  documents: DocumentItem[];
  sessions: ChatSession[];
  activeSessionId: string | null;
  selectedDocIds: string[];
  isUploading: boolean;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onUploadFile: (file: File) => void;
  onToggleDocScope: (docId: string) => void;
  onRequestDeleteDoc: (doc: DocumentItem) => void;
  onSelectSession: (sessionId: string) => void;
  onNewChat: () => void;
  onRequestDeleteSession: (session: ChatSession) => void;
  onLogout: () => void;
}

function StatusIndicator({ status }: { status: string }) {
  if (status === "ready") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-success-text)]">
        <CheckCircle2 aria-hidden="true" className="h-3 w-3 shrink-0" strokeWidth={2} />
        Ready
      </span>
    );
  }
  if (status === "failed") {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-danger-text)]">
        <XCircle aria-hidden="true" className="h-3 w-3 shrink-0" strokeWidth={2} />
        Failed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--color-warning-text)]">
      <Clock aria-hidden="true" className="h-3 w-3 shrink-0" strokeWidth={2} />
      Processing
    </span>
  );
}

export function Sidebar({
  user,
  documents,
  sessions,
  activeSessionId,
  selectedDocIds,
  isUploading,
  mobileOpen,
  onCloseMobile,
  onUploadFile,
  onToggleDocScope,
  onRequestDeleteDoc,
  onSelectSession,
  onNewChat,
  onRequestDeleteSession,
  onLogout,
}: SidebarProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [expandedSummaryId, setExpandedSummaryId] = useState<string | null>(null);

  const handleFileChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      onUploadFile(file);
      event.target.value = "";
    }
  };

  const handleDrop = (event: React.DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      onUploadFile(file);
    }
  };

  return (
    <>
      {mobileOpen && (
        <div
          aria-hidden="true"
          onClick={onCloseMobile}
          className="fixed inset-0 z-30 bg-black/40 lg:hidden"
        />
      )}

      <aside
        aria-label="Workspace sidebar"
        className={`fixed inset-y-0 start-0 z-40 flex h-dvh w-76 max-w-[85vw] flex-col border-e border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] overscroll-contain transition-transform duration-300 ease-out lg:static lg:max-w-none lg:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex items-center justify-between border-b border-[var(--color-border-subtle)] px-4 py-3.5">
          <FlexRagLogo size={24} />

          <div className="flex items-center gap-1.5">
            <ThemeToggle />
            <button
              type="button"
              onClick={onCloseMobile}
              aria-label="Close sidebar"
              className="btn-press inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--color-border-subtle)] text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] lg:hidden"
            >
              <X aria-hidden="true" className="h-4 w-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-4 py-4 overscroll-contain">
          {/* Chats */}
          <section aria-labelledby="sidebar-chats-heading">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="sidebar-chats-heading"
                className="text-xs font-semibold text-[var(--color-text-muted)]"
              >
                Chats
              </h2>
              <button
                type="button"
                onClick={onNewChat}
                className="btn-press inline-flex items-center gap-1 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)]"
              >
                <Plus aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                New chat
              </button>
            </div>

            {sessions.length === 0 ? (
              <p className="mt-2.5 text-xs text-[var(--color-text-muted)]">No chats yet.</p>
            ) : (
              <ul className="mt-2 space-y-0.5">
                {sessions.map((session) => {
                  const isActive = session.id === activeSessionId;
                  return (
                    <li key={session.id} className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onSelectSession(session.id);
                          onCloseMobile();
                        }}
                        aria-current={isActive ? "page" : undefined}
                        className={`btn-press flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2.5 py-2 text-start text-sm ${
                          isActive
                            ? "bg-[var(--color-bg-selected)] font-medium text-[var(--color-accent-text)]"
                            : "text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                        }`}
                      >
                        <MessageSquare
                          aria-hidden="true"
                          className="h-3.5 w-3.5 shrink-0"
                          strokeWidth={1.75}
                        />
                        <span className="truncate">{session.title || "Untitled chat"}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onRequestDeleteSession(session)}
                        aria-label={`Delete chat ${session.title || "Untitled chat"}`}
                        className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger-text)] sm:h-8 sm:w-8"
                      >
                        <Trash2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>

          {/* Documents */}
          <section aria-labelledby="sidebar-docs-heading">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="sidebar-docs-heading"
                className="tabular-nums text-xs font-semibold text-[var(--color-text-muted)]"
              >
                Documents ({documents.length})
              </h2>
              {selectedDocIds.length > 0 && (
                <span className="tabular-nums font-mono text-[11px] text-[var(--color-accent-text)]">
                  {selectedDocIds.length} selected
                </span>
              )}
            </div>

            <div
              onDragOver={(event) => {
                event.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`mt-2.5 rounded-lg border border-dashed p-2.5 transition-[border-color,background-color] duration-150 ${
                isDragging
                  ? "border-[var(--color-accent-solid)] bg-[var(--color-accent-soft)]"
                  : "border-[var(--color-border-strong)] bg-[var(--color-bg-subtle)]"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".pdf,.docx,.txt,.md"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="Choose document file to upload"
              />
              <button
                type="button"
                disabled={isUploading}
                onClick={() => fileInputRef.current?.click()}
                className="btn-press flex w-full items-center justify-center gap-2 rounded-md border border-[var(--color-border-strong)] bg-[var(--color-bg-surface)] px-3 py-2 text-xs font-medium text-[var(--color-text-primary)] hover:bg-[var(--color-bg-hover)] disabled:opacity-60"
              >
                <Upload aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={2} />
                {isUploading ? "Uploading…" : "Upload document"}
              </button>
              <p className="mt-1.5 text-center font-mono text-[11px] text-[var(--color-text-muted)]">
                PDF, DOCX, TXT, MD · 20 MB
              </p>
            </div>

            {documents.length > 0 && (
              <ul className="mt-3 space-y-2">
                {documents.map((doc) => {
                  const isScoped = selectedDocIds.includes(doc.id);
                  const isExpanded = expandedSummaryId === doc.id;
                  return (
                    <li
                      key={doc.id}
                      className={`rounded-lg border p-2.5 transition-[border-color,background-color] duration-150 ${
                        isScoped
                          ? "border-[var(--color-accent-border)] bg-[var(--color-accent-soft)]/50"
                          : "border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)]"
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <label className="mt-0.5 flex shrink-0 items-center">
                          <input
                            type="checkbox"
                            checked={isScoped}
                            disabled={doc.status !== "ready"}
                            onChange={() => onToggleDocScope(doc.id)}
                            aria-label={`Scope chat to ${doc.filename}`}
                            className="h-4 w-4 rounded border-[var(--color-border-input)] accent-[var(--color-accent-solid)]"
                          />
                        </label>

                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <FileText
                              aria-hidden="true"
                              className="h-3.5 w-3.5 shrink-0 text-[var(--color-text-muted)]"
                              strokeWidth={1.75}
                            />
                            <p
                              title={doc.filename}
                              className="truncate text-xs font-medium text-[var(--color-text-primary)]"
                            >
                              {doc.filename}
                            </p>
                          </div>

                          <div className="mt-1.5 flex items-center gap-2.5">
                            <StatusIndicator status={doc.status} />
                            <span className="tabular-nums font-mono text-[11px] text-[var(--color-text-muted)]">
                              {doc.page_count} {doc.page_count === 1 ? "page" : "pages"}
                            </span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => onRequestDeleteDoc(doc)}
                          aria-label={`Delete ${doc.filename}`}
                          className="btn-press inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:bg-[var(--color-danger-bg)] hover:text-[var(--color-danger-text)] sm:h-7 sm:w-7"
                        >
                          <Trash2 aria-hidden="true" className="h-3.5 w-3.5" strokeWidth={1.75} />
                        </button>
                      </div>

                      {doc.summary && (
                        <div className="mt-2 border-t border-[var(--color-border-subtle)]/70 pt-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedSummaryId(isExpanded ? null : doc.id)
                            }
                            aria-expanded={isExpanded}
                            className="flex w-full items-center justify-between text-[11px] font-medium text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
                          >
                            <span>Summary</span>
                            <ChevronDown
                              aria-hidden="true"
                              className={`h-3.5 w-3.5 transition-transform duration-150 ${
                                isExpanded ? "rotate-180" : ""
                              }`}
                              strokeWidth={1.75}
                            />
                          </button>
                          {isExpanded && (
                            <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)] text-pretty">
                              {doc.summary}
                            </p>
                          )}
                        </div>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </div>

        <div className="flex items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] px-4 py-3">
          <p className="min-w-0 flex-1 truncate text-xs text-[var(--color-text-secondary)]">
            {user.email}
          </p>
          <button
            type="button"
            onClick={onLogout}
            className="btn-press inline-flex shrink-0 items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] px-2.5 py-1.5 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
          >
            <LogOut aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
            Sign out
          </button>
        </div>
      </aside>
    </>
  );
}

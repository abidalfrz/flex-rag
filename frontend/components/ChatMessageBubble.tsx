"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BookOpen, Check, ChevronDown, Copy, FileText } from "lucide-react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";

import type { ChatMessage } from "@/lib/types";

gsap.registerPlugin(useGSAP);

interface ChatMessageBubbleProps {
  message: ChatMessage;
  onCopied?: () => void;
}

function normalizeMarkdown(raw: string): string {
  // Replace raw HTML <br> tags sometimes emitted inside Markdown tables with clean separators.
  return raw.replace(/<br\s*\/?>/gi, "  \n");
}

export function ChatMessageBubble({ message, onCopied }: ChatMessageBubbleProps) {
  const bubbleRef = useRef<HTMLElement>(null);
  const [citationsOpen, setCitationsOpen] = useState(false);
  const [copied, setCopied] = useState(false);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        { reduceMotion: "(prefers-reduced-motion: reduce)" },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          gsap.from(bubbleRef.current, {
            autoAlpha: 0,
            y: reduceMotion ? 0 : 8,
            duration: reduceMotion ? 0.12 : 0.24,
            ease: "power2.out",
            clearProps: "transform",
          });
        }
      );
      return () => mm.revert();
    },
    { scope: bubbleRef }
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message.content);
      setCopied(true);
      onCopied?.();
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  if (message.role === "user") {
    return (
      <article ref={bubbleRef} className="flex justify-end">
        <div className="max-w-[85%] rounded-xl rounded-ee-sm bg-[var(--color-accent-solid)] px-4 py-2.5 text-sm leading-relaxed text-[var(--color-text-on-accent)] sm:max-w-[75%]">
          <p className="whitespace-pre-wrap break-words">{message.content}</p>
        </div>
      </article>
    );
  }

  const hasCitations = message.citations && message.citations.length > 0;

  return (
    <article ref={bubbleRef} className="flex justify-start">
      <div className="w-full max-w-[76ch] min-w-0 rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-5 py-4">
        <div className="text-sm leading-relaxed text-[var(--color-text-primary)] break-words">
          {message.content ? (
            <ReactMarkdown
              remarkPlugins={[remarkGfm]}
              components={{
                h1: ({ children }) => (
                  <h2 className="mt-4 mb-2 font-[family-name:var(--font-display)] text-base font-bold text-[var(--color-text-primary)] first:mt-0">
                    {children}
                  </h2>
                ),
                h2: ({ children }) => (
                  <h3 className="mt-4 mb-2 font-[family-name:var(--font-display)] text-sm font-bold text-[var(--color-text-primary)] first:mt-0">
                    {children}
                  </h3>
                ),
                h3: ({ children }) => (
                  <h4 className="mt-3 mb-1.5 text-sm font-semibold text-[var(--color-text-primary)] first:mt-0">
                    {children}
                  </h4>
                ),
                p: ({ children }) => (
                  <p className="mb-3 last:mb-0 text-pretty">{children}</p>
                ),
                ul: ({ children }) => (
                  <ul className="mb-3 list-disc space-y-1.5 ps-5 last:mb-0">
                    {children}
                  </ul>
                ),
                ol: ({ children }) => (
                  <ol className="mb-3 list-decimal space-y-1.5 ps-5 last:mb-0">
                    {children}
                  </ol>
                ),
                li: ({ children }) => (
                  <li className="leading-relaxed">{children}</li>
                ),
                strong: ({ children }) => (
                  <strong className="font-semibold text-[var(--color-text-primary)]">
                    {children}
                  </strong>
                ),
                blockquote: ({ children }) => (
                  <blockquote className="my-3 border-s-2 border-[var(--color-accent-border)] ps-3 text-[var(--color-text-secondary)]">
                    {children}
                  </blockquote>
                ),
                code: ({ children }) => (
                  <code className="rounded bg-[var(--color-bg-subtle)] px-1.5 py-0.5 font-mono text-xs text-[var(--color-accent-text)]">
                    {children}
                  </code>
                ),
                pre: ({ children }) => (
                  <pre className="my-3 overflow-x-auto rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-subtle)] p-3 font-mono text-xs">
                    {children}
                  </pre>
                ),
                table: ({ children }) => (
                  <div className="my-3 overflow-x-auto rounded-lg border border-[var(--color-border-subtle)]">
                    <table className="w-full border-collapse text-start text-xs">
                      {children}
                    </table>
                  </div>
                ),
                thead: ({ children }) => (
                  <thead className="bg-[var(--color-bg-subtle)] text-[var(--color-text-primary)]">
                    {children}
                  </thead>
                ),
                th: ({ children }) => (
                  <th className="border-b border-[var(--color-border-subtle)] px-3 py-2 text-start font-semibold whitespace-nowrap">
                    {children}
                  </th>
                ),
                td: ({ children }) => (
                  <td className="border-b border-[var(--color-border-subtle)] px-3 py-2 align-top text-[var(--color-text-secondary)]">
                    {children}
                  </td>
                ),
              }}
            >
              {normalizeMarkdown(message.content)}
            </ReactMarkdown>
          ) : (
            <span className="inline-flex items-center gap-2 text-xs text-[var(--color-text-muted)]">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-[var(--color-accent-solid)]" />
              Thinking…
            </span>
          )}
          {message.isStreaming && message.content && (
            <span
              aria-hidden="true"
              className="ms-1 inline-block h-4 w-1.5 animate-pulse bg-[var(--color-accent-solid)] align-middle"
            />
          )}
        </div>

        {!message.isStreaming && (hasCitations || message.completion_tokens > 0 || message.content) && (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 border-t border-[var(--color-border-subtle)] pt-2.5">
            <div className="flex items-center gap-2">
              {hasCitations && (
                <button
                  type="button"
                  onClick={() => setCitationsOpen((prev) => !prev)}
                  aria-expanded={citationsOpen}
                  className="btn-press inline-flex items-center gap-1.5 rounded-md border border-[var(--color-border-subtle)] bg-[var(--color-bg-subtle)] px-2.5 py-1 text-xs font-medium text-[var(--color-text-secondary)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                >
                  <BookOpen aria-hidden="true" className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                  <span className="tabular-nums">
                    {message.citations.length} {message.citations.length === 1 ? "source" : "sources"}
                  </span>
                  <ChevronDown
                    aria-hidden="true"
                    className={`h-3.5 w-3.5 transition-transform duration-150 ${
                      citationsOpen ? "rotate-180" : ""
                    }`}
                    strokeWidth={1.75}
                  />
                </button>
              )}

              {message.content && (
                <button
                  type="button"
                  onClick={handleCopy}
                  aria-label={copied ? "Answer copied" : "Copy answer"}
                  className="btn-press inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--color-text-muted)] hover:bg-[var(--color-bg-hover)] hover:text-[var(--color-text-primary)]"
                >
                  <span className="relative flex h-3.5 w-3.5 items-center justify-center">
                    <Copy
                      aria-hidden="true"
                      strokeWidth={1.75}
                      className={`absolute h-3.5 w-3.5 transition-[opacity,transform,filter] duration-300 ease-out ${
                        copied ? "scale-25 opacity-0 blur-[4px]" : "scale-100 opacity-100 blur-0"
                      }`}
                    />
                    <Check
                      aria-hidden="true"
                      strokeWidth={2}
                      className={`absolute h-3.5 w-3.5 text-[var(--color-success-text)] transition-[opacity,transform,filter] duration-300 ease-out ${
                        copied ? "scale-100 opacity-100 blur-0" : "scale-25 opacity-0 blur-[4px]"
                      }`}
                    />
                  </span>
                </button>
              )}
            </div>

            {message.completion_tokens > 0 && (
              <span className="tabular-nums font-mono text-[11px] text-[var(--color-text-muted)]">
                {message.prompt_tokens} in · {message.completion_tokens} out
              </span>
            )}
          </div>
        )}

        {hasCitations && citationsOpen && (
          <ul className="mt-3 space-y-2">
            {message.citations.map((citation, index) => (
              <li
                key={`${citation.document_id}-${citation.page}-${index}`}
                className="rounded-lg border border-[var(--color-border-subtle)] bg-[var(--color-bg-subtle)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-[var(--color-text-primary)]">
                    <FileText
                      aria-hidden="true"
                      className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent-text)]"
                      strokeWidth={1.75}
                    />
                    <span className="truncate">{citation.filename}</span>
                  </span>
                  <span className="tabular-nums shrink-0 font-mono text-[11px] text-[var(--color-text-secondary)]">
                    p. {citation.page}
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-[var(--color-text-secondary)] text-pretty">
                  “{citation.snippet}…”
                </p>
              </li>
            ))}
          </ul>
        )}
      </div>
    </article>
  );
}

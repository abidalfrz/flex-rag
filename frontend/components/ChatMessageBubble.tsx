"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { BookOpen, Check, ChevronDown, Copy, FileText } from "lucide-react";

import type { ChatMessage } from "@/lib/types";

gsap.registerPlugin(useGSAP);

interface ChatMessageBubbleProps {
  message: ChatMessage;
  onCopied?: () => void;
}

function renderFormattedText(content: string) {
  const paragraphs = content.split(/\n{2,}/).filter((p) => p.trim().length > 0);
  if (paragraphs.length === 0) {
    return null;
  }

  return paragraphs.map((paragraph, pIndex) => {
    const lines = paragraph.split("\n");
    return (
      <p key={pIndex} className={pIndex > 0 ? "mt-3" : ""}>
        {lines.map((line, lIndex) => {
          const segments = line.split(/(\*\*[^*]+\*\*|\[[^\]]+,\s*p\.\s*\d+\])/g);
          return (
            <span key={lIndex}>
              {lIndex > 0 && <br />}
              {segments.map((segment, sIndex) => {
                if (segment.startsWith("**") && segment.endsWith("**")) {
                  return (
                    <strong key={sIndex} className="font-semibold text-[var(--color-text-primary)]">
                      {segment.slice(2, -2)}
                    </strong>
                  );
                }
                if (/^\[[^\]]+,\s*p\.\s*\d+\]$/.test(segment)) {
                  return (
                    <span
                      key={sIndex}
                      className="mx-0.5 inline-block rounded bg-[var(--color-accent-soft)] px-1.5 py-0.5 font-mono text-[12px] font-medium text-[var(--color-accent-text)]"
                    >
                      {segment}
                    </span>
                  );
                }
                return <span key={sIndex}>{segment}</span>;
              })}
            </span>
          );
        })}
      </p>
    );
  });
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
      <div className="w-full max-w-[72ch] rounded-xl border border-[var(--color-border-subtle)] bg-[var(--color-bg-surface)] px-5 py-4">
        <div className="prose-measure text-sm text-[var(--color-text-primary)]">
          {message.content ? (
            renderFormattedText(message.content)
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

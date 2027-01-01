"use client";

import { useRef, useState } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

import { api, ApiError } from "@/lib/api";
import type { User } from "@/lib/types";
import { DocumentPlanesAnchor } from "./DocumentPlanesAnchor";
import { FlexRagLogo } from "./FlexRagLogo";
import { ThemeToggle } from "./ThemeToggle";

gsap.registerPlugin(useGSAP);

interface AuthViewProps {
  onAuthenticated: (user: User) => void;
}

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const authCardRef = useRef<HTMLElement>(null);
  const cardGlowRef = useRef<HTMLDivElement>(null);
  const tabIndicatorRef = useRef<HTMLDivElement>(null);
  const formHeadingRef = useRef<HTMLHeadingElement>(null);
  const emailInputRef = useRef<HTMLInputElement>(null);
  const passwordInputRef = useRef<HTMLInputElement>(null);
  const hasMountedMode = useRef(false);

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fieldError, setFieldError] = useState<{ email?: string; password?: string }>({});
  const [serverError, setServerError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Staged editorial hero entrance + desktop pointer-tracking highlight on auth card
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(
        {
          reduceMotion: "(prefers-reduced-motion: reduce)",
          normalMotion: "(prefers-reduced-motion: no-preference)",
          finePointer: "(hover: hover) and (pointer: fine)",
        },
        (context) => {
          const reduceMotion = Boolean(context.conditions?.reduceMotion);
          const finePointer = Boolean(context.conditions?.finePointer);

          const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
          if (reduceMotion) {
            tl.from([".hero-line", ".auth-reveal"], {
              autoAlpha: 0,
              duration: 0.14,
              clearProps: "opacity,visibility",
            });
            return;
          }

          tl.from(".hero-line", {
            yPercent: 105,
            duration: 0.55,
            stagger: 0.1,
            clearProps: "transform",
          }).from(
            ".auth-reveal",
            {
              autoAlpha: 0,
              y: 12,
              filter: "blur(4px)",
              duration: 0.34,
              stagger: 0.1,
              ease: "power2.out",
              clearProps: "transform,filter",
            },
            "-=0.28"
          );

          if (!finePointer || !authCardRef.current || !cardGlowRef.current) {
            return;
          }

          const card = authCardRef.current;
          const glow = cardGlowRef.current;
          const moveX = gsap.quickTo(glow, "x", { duration: 0.35, ease: "power3.out" });
          const moveY = gsap.quickTo(glow, "y", { duration: 0.35, ease: "power3.out" });

          const onPointerMove = (event: PointerEvent) => {
            const rect = card.getBoundingClientRect();
            moveX(event.clientX - rect.left);
            moveY(event.clientY - rect.top);
            gsap.to(glow, { autoAlpha: 1, duration: 0.2, overwrite: "auto" });
          };

          const onPointerLeave = () => {
            gsap.to(glow, { autoAlpha: 0, duration: 0.25, overwrite: "auto" });
          };

          card.addEventListener("pointermove", onPointerMove);
          card.addEventListener("pointerleave", onPointerLeave);
          return () => {
            card.removeEventListener("pointermove", onPointerMove);
            card.removeEventListener("pointerleave", onPointerLeave);
          };
        }
      );
      return () => mm.revert();
    },
    { scope: containerRef }
  );

  // Sliding tab indicator + subtle 4px directional text swap (skip first render)
  useGSAP(
    () => {
      if (!hasMountedMode.current) {
        hasMountedMode.current = true;
        return;
      }

      const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (tabIndicatorRef.current) {
        gsap.to(tabIndicatorRef.current, {
          xPercent: mode === "login" ? 0 : 100,
          duration: reduceMotion ? 0.01 : 0.35,
          ease: "power3.out",
          overwrite: "auto",
        });
      }
      if (formHeadingRef.current) {
        gsap.fromTo(
          formHeadingRef.current,
          { autoAlpha: 0, y: reduceMotion ? 0 : 4 },
          {
            autoAlpha: 1,
            y: 0,
            duration: reduceMotion ? 0.1 : 0.22,
            ease: "power2.out",
            clearProps: "transform",
            overwrite: "auto",
          }
        );
      }
    },
    { scope: containerRef, dependencies: [mode] }
  );

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setServerError("");

    const nextFieldError: { email?: string; password?: string } = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      nextFieldError.email = "Enter a valid email address such as name@example.com.";
    }
    if (password.length < 6) {
      nextFieldError.password = "Use at least 6 characters for your password.";
    }

    if (nextFieldError.email || nextFieldError.password) {
      setFieldError(nextFieldError);
      if (nextFieldError.email) {
        emailInputRef.current?.focus();
      } else {
        passwordInputRef.current?.focus();
      }
      return;
    }

    setFieldError({});
    setIsSubmitting(true);
    try {
      const response =
        mode === "login"
          ? await api.login(trimmedEmail, password)
          : await api.register(trimmedEmail, password);
      onAuthenticated(response.user);
    } catch (error) {
      if (error instanceof ApiError) {
        setServerError(error.message);
      } else {
        setServerError("Unable to reach the server. Check that the backend is running and try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      ref={containerRef}
      className="flex min-h-dvh w-full flex-col bg-[var(--color-bg-canvas)]"
    >
      <header className="flex items-center justify-between px-6 py-5 sm:px-10">
        <FlexRagLogo size={28} />
        <ThemeToggle />
      </header>

      <main
        id="main-content"
        className="mx-auto grid w-full max-w-5xl flex-1 items-center gap-12 px-6 py-10 sm:px-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,410px)] lg:gap-16"
      >
        <section className="min-w-0 space-y-6">
          <div className="space-y-4">
            <h1 className="heading-display text-4xl font-bold text-[var(--color-text-primary)] sm:text-5xl">
              <span className="block overflow-hidden pb-1">
                <span className="hero-line block">Read less.</span>
              </span>
              <span className="block overflow-hidden pb-1">
                <span className="hero-line block">Ask your documents directly.</span>
              </span>
            </h1>
            <p className="auth-reveal prose-measure text-base text-[var(--color-text-secondary)]">
              Upload PDF, DOCX, or text files and get clear answers linked straight to the exact page.
            </p>
          </div>

          <DocumentPlanesAnchor />
        </section>

        <section
          ref={authCardRef}
          className="auth-reveal surface-elevated relative overflow-hidden rounded-xl p-6 sm:p-8"
        >
          <div
            ref={cardGlowRef}
            aria-hidden="true"
            className="pointer-events-none invisible absolute -left-28 -top-28 h-56 w-56 rounded-full opacity-0"
            style={{
              background:
                "radial-gradient(circle, color-mix(in oklch, var(--color-accent-solid) 14%, transparent) 0%, transparent 70%)",
            }}
          />

          <div
            role="tablist"
            aria-label="Authentication mode"
            className="relative grid grid-cols-2 rounded-lg bg-[var(--color-bg-subtle)] p-1"
          >
            <div
              ref={tabIndicatorRef}
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-md bg-[var(--color-bg-surface)] shadow-xs"
            />
            <button
              type="button"
              role="tab"
              aria-selected={mode === "login"}
              onClick={() => {
                setMode("login");
                setServerError("");
                setFieldError({});
              }}
              className={`btn-press relative z-10 rounded-md px-3 py-2 text-sm font-medium ${
                mode === "login"
                  ? "text-[var(--color-text-primary)]"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === "register"}
              onClick={() => {
                setMode("register");
                setServerError("");
                setFieldError({});
              }}
              className={`btn-press relative z-10 rounded-md px-3 py-2 text-sm font-medium ${
                mode === "register"
                  ? "text-[var(--color-text-primary)]"
                  : "text-[var(--color-text-secondary)] hover:text-[var(--color-text-primary)]"
              }`}
            >
              Create account
            </button>
          </div>

          <h2
            ref={formHeadingRef}
            className="mt-6 font-[family-name:var(--font-display)] text-xl font-bold tracking-tight text-[var(--color-text-primary)]"
          >
            {mode === "login" ? "Sign in" : "Create account"}
          </h2>

          {serverError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-[var(--color-danger-solid)]/30 bg-[var(--color-danger-bg)] px-3.5 py-2.5 text-sm text-[var(--color-danger-text)]"
            >
              {serverError}
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="mt-5 space-y-4">
            <div>
              <label
                htmlFor="auth-email"
                className="block text-sm font-medium text-[var(--color-text-primary)]"
              >
                Email
              </label>
              <input
                ref={emailInputRef}
                id="auth-email"
                name="email"
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="name@example.com"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                aria-invalid={Boolean(fieldError.email)}
                aria-describedby={fieldError.email ? "auth-email-error" : undefined}
                className="mt-1.5 block w-full rounded-lg border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
              />
              {fieldError.email && (
                <p id="auth-email-error" className="mt-1.5 text-xs text-[var(--color-danger-text)]">
                  {fieldError.email}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="auth-password"
                className="block text-sm font-medium text-[var(--color-text-primary)]"
              >
                Password
              </label>
              <input
                ref={passwordInputRef}
                id="auth-password"
                name="password"
                type="password"
                autoComplete={mode === "login" ? "current-password" : "new-password"}
                placeholder="At least 6 characters"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                aria-invalid={Boolean(fieldError.password)}
                aria-describedby={fieldError.password ? "auth-password-error" : undefined}
                className="mt-1.5 block w-full rounded-lg border border-[var(--color-border-input)] bg-[var(--color-bg-surface)] px-3.5 py-2.5 text-base sm:text-sm text-[var(--color-text-primary)] placeholder:text-[var(--color-text-muted)]"
              />
              {fieldError.password && (
                <p id="auth-password-error" className="mt-1.5 text-xs text-[var(--color-danger-text)]">
                  {fieldError.password}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-press mt-2 flex w-full items-center justify-center rounded-lg bg-[var(--color-accent-solid)] px-4 py-2.5 text-sm font-medium text-[var(--color-text-on-accent)] hover:bg-[var(--color-accent-solid-hover)] disabled:opacity-60"
            >
              {isSubmitting
                ? mode === "login"
                  ? "Signing in…"
                  : "Creating account…"
                : mode === "login"
                  ? "Sign in"
                  : "Create account"}
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

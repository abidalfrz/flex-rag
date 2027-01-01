"use client";

interface FlexRagLogoProps {
  size?: number;
  showWordmark?: boolean;
  className?: string;
}

export function FlexRagLogo({
  size = 28,
  showWordmark = true,
  className = "",
}: FlexRagLogoProps) {
  return (
    <span className={`group inline-flex items-center gap-2.5 ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 32 32"
        fill="none"
        aria-hidden="true"
        className="shrink-0 text-[var(--color-text-primary)]"
      >
        {/* Document spine + top folded corner forming the geometric "F" */}
        <path
          d="M5 4H21.5L27 9.5V12H12V28H5V4Z"
          fill="currentColor"
        />
        {/* Extracted retrieval bar with 3px negative-space channel */}
        <path
          d="M15 15.5H27V21.5H18.5L15 18V15.5Z"
          fill="var(--color-accent-solid)"
          className="transition-transform duration-150 ease-out group-hover:translate-x-[1.5px]"
        />
        {/* Grounded citation anchor */}
        <rect
          x="15"
          y="24.5"
          width="5.5"
          height="3.5"
          fill="currentColor"
          opacity="0.32"
        />
      </svg>

      {showWordmark && (
        <span className="font-[family-name:var(--font-display)] text-lg font-bold tracking-[-0.02em] text-[var(--color-text-primary)]">
          Flex<span className="text-[var(--color-accent-text)]">RAG</span>
        </span>
      )}
    </span>
  );
}

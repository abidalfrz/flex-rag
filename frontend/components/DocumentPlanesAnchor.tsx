"use client";

import { useRef } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";

gsap.registerPlugin(useGSAP);

interface PlaneConfig {
  id: string;
  folio: string;
  baseX: number;
  baseY: number;
  depth: number;
  fill: string;
  stroke: string;
  isFront?: boolean;
}

const PLANES: PlaneConfig[] = [
  {
    id: "plane-1",
    folio: "01",
    baseX: 0,
    baseY: 36,
    depth: 3,
    fill: "var(--color-bg-subtle)",
    stroke: "var(--color-border-subtle)",
  },
  {
    id: "plane-2",
    folio: "02",
    baseX: 46,
    baseY: 24,
    depth: 6,
    fill: "var(--color-bg-subtle)",
    stroke: "var(--color-border-subtle)",
  },
  {
    id: "plane-3",
    folio: "03",
    baseX: 92,
    baseY: 12,
    depth: 9,
    fill: "var(--color-bg-surface)",
    stroke: "var(--color-border-strong)",
  },
  {
    id: "plane-4",
    folio: "04",
    baseX: 138,
    baseY: 0,
    depth: 13,
    fill: "var(--color-bg-surface)",
    stroke: "var(--color-border-strong)",
    isFront: true,
  },
];

export function DocumentPlanesAnchor() {
  const stageRef = useRef<HTMLDivElement>(null);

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

          // Set resting positions for all planes
          PLANES.forEach((plane) => {
            gsap.set(`.${plane.id}`, { x: plane.baseX, y: plane.baseY });
          });

          if (reduceMotion) {
            gsap.from(".planes-stage", {
              autoAlpha: 0,
              duration: 0.14,
              clearProps: "opacity,visibility",
            });
            return;
          }

          // Staggered architectural fan-out from tight stack
          const tl = gsap.timeline({ delay: 0.18, defaults: { ease: "power3.out" } });
          PLANES.forEach((plane, index) => {
            tl.from(
              `.${plane.id}`,
              {
                x: plane.baseX - index * 24,
                y: plane.baseY + (3 - index) * 4 + 10,
                autoAlpha: 0,
                duration: 0.62,
              },
              index * 0.08
            );
          });

          tl.from(
            ".accent-bar",
            {
              scaleX: 0,
              transformOrigin: "left center",
              duration: 0.45,
              ease: "power3.out",
            },
            "-=0.25"
          );

          if (!finePointer || !stageRef.current) {
            return;
          }

          const stage = stageRef.current;
          const movers = PLANES.map((plane) => ({
            plane,
            xTo: gsap.quickTo(`.${plane.id}`, "x", { duration: 0.45, ease: "power3.out" }),
            yTo: gsap.quickTo(`.${plane.id}`, "y", { duration: 0.45, ease: "power3.out" }),
          }));

          const onPointerMove = (event: PointerEvent) => {
            const rect = stage.getBoundingClientRect();
            const normX = ((event.clientX - rect.left) / rect.width - 0.5) * 2;
            const normY = ((event.clientY - rect.top) / rect.height - 0.5) * 2;
            movers.forEach(({ plane, xTo, yTo }) => {
              xTo(plane.baseX + normX * plane.depth);
              yTo(plane.baseY + normY * (plane.depth * 0.65));
            });
          };

          const onPointerLeave = () => {
            movers.forEach(({ plane, xTo, yTo }) => {
              xTo(plane.baseX);
              yTo(plane.baseY);
            });
          };

          stage.addEventListener("pointermove", onPointerMove);
          stage.addEventListener("pointerleave", onPointerLeave);
          return () => {
            stage.removeEventListener("pointermove", onPointerMove);
            stage.removeEventListener("pointerleave", onPointerLeave);
          };
        }
      );
      return () => mm.revert();
    },
    { scope: stageRef }
  );

  return (
    <div
      ref={stageRef}
      aria-hidden="true"
      className="planes-stage relative w-full max-w-[440px] pt-2 select-none"
    >
      <svg
        viewBox="-14 -14 420 228"
        width="420"
        height="228"
        fill="none"
        className="h-auto w-full overflow-visible"
      >
        <defs>
          <filter id="front-plane-shadow" x="-12%" y="-12%" width="128%" height="132%">
            <feDropShadow dx="0" dy="8" stdDeviation="7" floodColor="#000000" floodOpacity="0.09" />
          </filter>
        </defs>

        {PLANES.map((plane) => (
          <g
            key={plane.id}
            className={plane.id}
            filter={plane.isFront ? "url(#front-plane-shadow)" : undefined}
          >
            {/* Geometric page with FlexRAG signature 45-degree folded top-right corner */}
            <path
              d="M0 6C0 2.686 2.686 0 6 0H218L244 26V160C244 163.314 241.314 166 238 166H6C2.686 166 0 163.314 0 160V6Z"
              fill={plane.fill}
              stroke={plane.stroke}
              strokeWidth="1.25"
            />
            {/* Folded corner crease */}
            <path
              d="M218 0V20C218 23.314 220.686 26 224 26H244"
              stroke={plane.stroke}
              strokeWidth="1.25"
              strokeLinejoin="round"
            />

            {/* Micro folio index */}
            <text
              x="18"
              y="26"
              fill={plane.isFront ? "var(--color-accent-text)" : "var(--color-text-muted)"}
              fontFamily="var(--font-mono)"
              fontSize="10"
              fontWeight={plane.isFront ? "600" : "500"}
              letterSpacing="0.06em"
            >
              {plane.folio}
            </text>

            {/* Minimal architectural page hairlines */}
            <line
              x1="18"
              y1="44"
              x2="196"
              y2="44"
              stroke="var(--color-border-subtle)"
              strokeWidth="1"
            />
            <line
              x1="18"
              y1="62"
              x2="164"
              y2="62"
              stroke="var(--color-border-subtle)"
              strokeWidth="1"
            />

            {plane.isFront ? (
              <>
                {/* Signature cobalt extracted bar echoing FlexRagLogo */}
                <rect
                  className="accent-bar"
                  x="18"
                  y="82"
                  width="148"
                  height="14"
                  rx="3"
                  fill="var(--color-accent-soft)"
                  stroke="var(--color-accent-border)"
                  strokeWidth="1"
                />
                <rect
                  className="accent-bar"
                  x="18"
                  y="82"
                  width="4"
                  height="14"
                  rx="2"
                  fill="var(--color-accent-solid)"
                />
                <line
                  x1="30"
                  y1="89"
                  x2="132"
                  y2="89"
                  stroke="var(--color-accent-solid)"
                  strokeWidth="2"
                  strokeLinecap="round"
                />

                {/* Grounded lower page structure */}
                <line
                  x1="18"
                  y1="116"
                  x2="210"
                  y2="116"
                  stroke="var(--color-border-subtle)"
                  strokeWidth="1"
                />
                <line
                  x1="18"
                  y1="132"
                  x2="142"
                  y2="132"
                  stroke="var(--color-border-subtle)"
                  strokeWidth="1"
                />

                {/* Bottom-left citation anchor block echoing FlexRagLogo */}
                <rect
                  x="18"
                  y="146"
                  width="24"
                  height="5"
                  rx="1.5"
                  fill="var(--color-text-primary)"
                  opacity="0.28"
                />
              </>
            ) : (
              <>
                <line
                  x1="18"
                  y1="80"
                  x2="138"
                  y2="80"
                  stroke="var(--color-border-subtle)"
                  strokeWidth="1"
                />
                <line
                  x1="18"
                  y1="98"
                  x2="112"
                  y2="98"
                  stroke="var(--color-border-subtle)"
                  strokeWidth="1"
                />
              </>
            )}
          </g>
        ))}
      </svg>
    </div>
  );
}

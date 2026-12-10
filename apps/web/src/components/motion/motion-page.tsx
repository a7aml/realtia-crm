"use client";

import { useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import {
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useRef,
} from "react";
import { DURATION, EASE } from "@/lib/motion";

// The first page of a visit appears at once (nothing changed yet); every
// page after that arrives with the transition, whether its frame stays
// mounted (staff shells) or is mounted again (portal pages).
let visitStarted = false;

/** Reports path changes. Alone in a boundary: the page still prerenders. */
function PathWatcher({ onPath }: { onPath: (path: string) => void }) {
  const pathname = usePathname();
  useEffect(() => onPath(pathname), [pathname, onPath]);
  return null;
}

/**
 * The page area: on a new path the page fades in and rises 8px. The page is
 * not remounted by this (its state and data stay), the sidebar and top bar
 * do not move, and clicks are never blocked. Search params alone (filters,
 * tabs) do not replay it.
 */
export function MotionPage({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const shown = useRef<string | null>(null);
  const running = useRef<Animation | null>(null);

  const onPath = useCallback(
    (pathname: string) => {
      const before = shown.current;
      shown.current = pathname;
      if (before === pathname) return;
      if (!visitStarted) {
        visitStarted = true;
        return;
      }
      const element = scope.current;
      if (!element) return;
      running.current?.cancel();
      // The browser's own animation, with no fill: it never writes inline
      // styles, so a stopped or interrupted run can't leave the page
      // invisible, and no transform stays on the wrapper afterwards (it
      // would contain the page's fixed elements).
      running.current = element.animate(
        reduce
          ? [{ opacity: 0 }, { opacity: 1 }]
          : [
              { opacity: 0, transform: "translateY(8px)" },
              { opacity: 1, transform: "translateY(0px)" },
            ],
        {
          duration: DURATION.base * 1000,
          easing: `cubic-bezier(${EASE.out.join(", ")})`,
        },
      );
    },
    [reduce],
  );

  useEffect(() => () => running.current?.cancel(), []);

  return (
    <div ref={scope} className={className}>
      <Suspense fallback={null}>
        <PathWatcher onPath={onPath} />
      </Suspense>
      {children}
    </div>
  );
}

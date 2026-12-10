"use client";

import { useAnimate, useReducedMotion } from "motion/react";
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
  const [scope, animate] = useAnimate<HTMLDivElement>();
  const reduce = useReducedMotion();
  const shown = useRef<string | null>(null);
  const running = useRef<(() => void) | null>(null);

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
      running.current?.();
      const controls = animate(
        element,
        reduce
          ? { opacity: [0, 1] }
          : {
              opacity: [0, 1],
              transform: ["translateY(8px)", "translateY(0px)"],
            },
        { duration: DURATION.base, ease: EASE.out },
      );
      // A transform left on the wrapper would make it the containing block
      // of fixed elements inside the page: clear it once in place.
      const clear = () => {
        element.style.transform = "";
        element.style.opacity = "";
      };
      void controls.then(clear);
      running.current = () => {
        controls.stop();
        clear();
      };
    },
    [animate, scope, reduce],
  );

  useEffect(() => () => running.current?.(), []);

  return (
    <div ref={scope} className={className}>
      <Suspense fallback={null}>
        <PathWatcher onPath={onPath} />
      </Suspense>
      {children}
    </div>
  );
}

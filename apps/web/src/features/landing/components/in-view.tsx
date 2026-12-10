"use client";

import { m } from "motion/react";
import type { ReactNode } from "react";
import { enter, staggerDelay } from "@/lib/motion";

/**
 * Fades content up 8px the first time it scrolls into view, then stays.
 * Reduced motion keeps only the fade (MotionConfig in app-providers).
 */
export function InView({
  index = 0,
  className,
  children,
}: {
  /** Position in its group: later items start a little later. */
  index?: number;
  className?: string;
  children: ReactNode;
}) {
  return (
    <m.div
      className={className}
      initial={{ opacity: 0, y: 8 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.2 }}
      transition={{ ...enter(), delay: staggerDelay(index) }}
    >
      {children}
    </m.div>
  );
}

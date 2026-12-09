"use client";

import { useReducedMotion } from "motion/react";
import { DURATION } from "@/lib/motion";

/**
 * Recharts animation props from the motion tokens: series grow in once and
 * glide to new values when the data changes; off with reduced motion.
 */
export function useChartMotion() {
  const reduced = useReducedMotion();
  return {
    isAnimationActive: !reduced,
    animationDuration: DURATION.slow * 1000,
    animationEasing: "ease-out",
  } as const;
}

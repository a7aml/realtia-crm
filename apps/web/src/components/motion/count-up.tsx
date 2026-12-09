"use client";

import { useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { DURATION } from "@/lib/motion";

// The first number in a formatted value: "S$1,250,000", "S$1.2M", "45.5%".
const NUMBER = /\d[\d,]*(?:\.\d+)?/;

/** Ease-out cubic: fast start, gentle landing (no overshoot). */
const easeOut = (t: number) => 1 - (1 - t) ** 3;

function splitValue(text: string) {
  const match = NUMBER.exec(text);
  if (!match) return null;
  const raw = match[0];
  const decimals = raw.split(".")[1]?.length ?? 0;
  return {
    before: text.slice(0, match.index),
    after: text.slice(match.index + raw.length),
    target: Number(raw.replaceAll(",", "")),
    format: new Intl.NumberFormat("en-SG", {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
      useGrouping: raw.includes(","),
    }),
  };
}

/**
 * Shows an already formatted figure, counting its number up from zero once,
 * when it first appears (design rules: count-ups once, about 250ms). Later
 * changes show at once. Screen readers only get the final value; with
 * reduced motion the value is shown as is.
 */
export function CountUp({ value }: { value: string }) {
  const reduced = useReducedMotion();
  const [first] = useState(value);
  const [display, setDisplay] = useState<string | null>(null);

  useEffect(() => {
    const parts = splitValue(first);
    if (reduced || !parts || parts.target === 0) return;
    let frame = 0;
    const start = performance.now();
    const step = (now: number) => {
      const t = Math.min((now - start) / (DURATION.slow * 1000), 1);
      setDisplay(
        t === 1
          ? null
          : parts.before +
              parts.format.format(parts.target * easeOut(t)) +
              parts.after,
      );
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [first, reduced]);

  if (display === null || value !== first) return value;
  return (
    <>
      <span aria-hidden="true">{display}</span>
      <span className="sr-only">{value}</span>
    </>
  );
}

"use client";

import { AnimatePresence, m, useReducedMotion } from "motion/react";
import type { ReactNode } from "react";
import { enter, fadeIn, listItem, staggerDelay } from "@/lib/motion";

interface RevealProps {
  /** Position in its group: later items start a little later. */
  index?: number;
  className?: string;
  children: ReactNode;
}

/**
 * Content arriving in place of its skeleton: it fades up 8px, staggered by
 * index. Plays once, when it mounts.
 */
export function Reveal({ index = 0, className, children }: RevealProps) {
  return (
    <m.div
      className={className}
      // Values rather than the fadeUp variants: a variant's own transition
      // would override this per-item delay.
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ ...enter(), delay: staggerDelay(index) }}
    >
      {children}
    </m.div>
  );
}

interface MotionListProps {
  /** Render an <ol> (order matters, like a history) instead of a <ul>. */
  ordered?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * A list whose rows animate when they are added or removed, not when the
 * list first shows. Its children must be <MotionListItem>s with keys.
 */
export function MotionList({ ordered, className, children }: MotionListProps) {
  const List = ordered ? "ol" : "ul";
  return (
    <List className={className}>
      <AnimatePresence initial={false}>{children}</AnimatePresence>
    </List>
  );
}

interface MotionListItemProps {
  className?: string;
  children: ReactNode;
}

/**
 * A row of a <MotionList>: it opens to its height when added and closes
 * the gap when removed (a fade only with reduced motion). Put the row's
 * padding on an inner element so the height can reach 0.
 */
export function MotionListItem({ className, children }: MotionListItemProps) {
  const reduced = useReducedMotion();
  return (
    <m.li
      className={className}
      variants={reduced ? fadeIn : listItem}
      initial="hidden"
      animate="shown"
      exit="gone"
    >
      {children}
    </m.li>
  );
}

interface SwapProps {
  /** Names what is showing; a new key fades the old content out first. */
  stateKey: string;
  children: ReactNode;
}

/**
 * Fades between two states of one place, such as a list and its empty
 * state, instead of cutting. Nothing plays when it first shows.
 */
export function Swap({ stateKey, children }: SwapProps) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <m.div
        key={stateKey}
        variants={fadeIn}
        initial="hidden"
        animate="shown"
        exit="gone"
      >
        {children}
      </m.div>
    </AnimatePresence>
  );
}

import type { Transition, Variants } from "motion/react";

/**
 * The one set of motion tokens (design rules §0.7): short, ease-out, no
 * bounce, nothing over 300ms. CSS uses the same values through the
 * --motion-* variables in globals.css. Reduced motion is handled once by
 * <MotionConfig reducedMotion="user"> (transforms off, fades kept) and the
 * matching media query in globals.css.
 */
export const DURATION = {
  /** Hover, press, small state changes. */
  fast: 0.12,
  /** Most enters: menus, rows, page content. */
  base: 0.2,
  /** The largest moves: sheets, the board. Never above 0.3. */
  slow: 0.25,
} as const;

export const EASE = {
  /** Entrances and most transitions. */
  out: [0.22, 1, 0.36, 1],
  /** Exits. */
  in: [0.4, 0, 1, 1],
} as const satisfies Record<string, readonly [number, number, number, number]>;

/**
 * Drag, drop and layout moves. Critically damped (damping = 2·√stiffness),
 * so it settles without overshoot: no bounce (design rules §0.7).
 */
export const SPRING: Transition = {
  type: "spring",
  stiffness: 400,
  damping: 40,
  mass: 1,
};

export const enter = (duration: number = DURATION.base): Transition => ({
  duration,
  ease: EASE.out,
});

export const exit = (duration: number = DURATION.fast): Transition => ({
  duration,
  ease: EASE.in,
});

/** Only the first rows of a list are staggered; the rest appear at once. */
export const STAGGER_LIMIT = 12;
/** Gap between staggered children, in seconds. */
export const STAGGER_STEP = 0.03;

/** The delay of the nth staggered item (0 past the limit). */
export const staggerDelay = (index: number, step = STAGGER_STEP) =>
  index < STAGGER_LIMIT ? index * step : 0;

export const fadeIn: Variants = {
  hidden: { opacity: 0 },
  shown: { opacity: 1, transition: enter() },
  gone: { opacity: 0, transition: exit() },
};

/** Content arriving: up 8px into place. */
export const fadeUp: Variants = {
  hidden: { opacity: 0, y: 8 },
  shown: { opacity: 1, y: 0, transition: enter() },
  gone: { opacity: 0, y: 4, transition: exit() },
};

/** Floating layers growing from their trigger. */
export const scaleIn: Variants = {
  hidden: { opacity: 0, scale: 0.97 },
  shown: { opacity: 1, scale: 1, transition: enter(DURATION.fast) },
  gone: { opacity: 0, scale: 0.97, transition: exit() },
};

/** Side panels. */
export const slideInRight: Variants = {
  hidden: { opacity: 0, x: 24 },
  shown: { opacity: 1, x: 0, transition: enter(DURATION.slow) },
  gone: { opacity: 0, x: 24, transition: exit(DURATION.base) },
};

/** A parent that staggers its children (pair with fadeUp children). */
export const staggerContainer = (step = STAGGER_STEP): Variants => ({
  hidden: {},
  shown: { transition: { staggerChildren: step } },
});

/**
 * A list row added or removed: it opens to its height and fades in, and
 * closes the gap when it leaves. It clips only while it animates, so focus
 * rings show the rest of the time. Put the row's padding on an inner
 * element, so the height can reach 0.
 */
export const listItem: Variants = {
  hidden: { opacity: 0, height: 0, overflow: "hidden" },
  shown: {
    opacity: 1,
    height: "auto",
    transition: enter(),
    transitionEnd: { overflow: "visible" },
  },
  gone: {
    opacity: 0,
    height: 0,
    overflow: "hidden",
    transition: exit(DURATION.base),
  },
};

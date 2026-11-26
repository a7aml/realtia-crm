import type { MouseEvent } from "react";

/**
 * A click on a table row itself, not on its links and buttons, and not
 * inside a dialog opened from the row (React events bubble out of portals).
 */
export function isPlainRowClick(
  event: MouseEvent<HTMLTableRowElement>,
): boolean {
  const target = event.target as HTMLElement;
  return (
    event.currentTarget.contains(target) &&
    target.closest("a, button, [role='menuitem']") === null
  );
}

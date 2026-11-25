"use client";

import type { ReactElement } from "react";
import { cn } from "cn";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

export const UNAVAILABLE_REASON = "Not available yet";

interface UnavailableActionProps {
  /** The control to show (button, link-like item). It is made inert. */
  children: ReactElement;
  reason?: string;
}

/**
 * A control whose feature is not built yet (design rules §6: disabled things
 * explain why). It stays focusable and hoverable so the tooltip can be read;
 * aria-disabled tells assistive tech it does nothing.
 */
export function UnavailableAction({
  children,
  reason = UNAVAILABLE_REASON,
}: UnavailableActionProps) {
  const control = children as ReactElement<{
    className?: string;
    onClick?: unknown;
  }>;
  return (
    <Tooltip>
      <TooltipTrigger
        render={control}
        aria-disabled="true"
        className={cn(control.props.className, "cursor-not-allowed opacity-60")}
        onClick={(event) => event.preventDefault()}
      />
      <TooltipContent>{reason}</TooltipContent>
    </Tooltip>
  );
}

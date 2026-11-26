"use client";

import type { LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

interface IconButtonProps {
  icon: LucideIcon;
  /** Read by screen readers and shown as the tooltip (design rules §0.2). */
  label: string;
  onClick: () => void;
  disabled?: boolean;
  variant?: "ghost" | "outline" | "destructive";
}

/** An icon-only button with its aria-label and a matching tooltip. */
export function IconButton({
  icon: Icon,
  label,
  onClick,
  disabled = false,
  variant = "ghost",
}: IconButtonProps) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            type="button"
            variant={variant}
            size="icon"
            aria-label={label}
            disabled={disabled}
            onClick={onClick}
          />
        }
      >
        <Icon aria-hidden="true" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}

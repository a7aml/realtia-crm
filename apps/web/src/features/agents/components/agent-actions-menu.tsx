"use client";

import {
  Ban,
  Ellipsis,
  KeyRound,
  Pencil,
  RotateCcw,
  Trash2,
  UserRound,
} from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { type AgentSummary, agentName } from "../types";
import { type AgentAction, AgentConfirmDialog } from "./agent-confirm-dialog";
import { TemporaryPasswordDialog } from "./temporary-password-dialog";

interface AgentActionsMenuProps {
  agent: AgentSummary;
  /** Omitted on the detail page, which has its own Edit button. */
  onEdit?: () => void;
  showViewLink?: boolean;
  onDeleted?: () => void;
}

/** The "…" menu for one agent, with its confirmations and the password dialog. */
export function AgentActionsMenu({
  agent,
  onEdit,
  showViewLink = false,
  onDeleted,
}: AgentActionsMenuProps) {
  const [action, setAction] = useState<AgentAction | null>(null);
  const [password, setPassword] = useState<string | null>(null);
  const name = agentName(agent);
  const isSuspended = agent.status === "SUSPENDED";
  // Agents who signed in always have history; the API decides the rest.
  const canDelete = agent.lastLoginAt === null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size="icon"
              aria-label={`Actions for ${name}`}
            />
          }
        >
          <Ellipsis aria-hidden="true" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-52">
          {showViewLink && (
            <DropdownMenuItem
              render={<Link href={`/admin/agents/${agent.id}`} />}
            >
              <UserRound aria-hidden="true" />
              View details
            </DropdownMenuItem>
          )}
          {onEdit && (
            <DropdownMenuItem onClick={onEdit}>
              <Pencil aria-hidden="true" />
              Edit
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onClick={() => setAction("reset")}>
            <KeyRound aria-hidden="true" />
            Reset password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {isSuspended ? (
            <DropdownMenuItem onClick={() => setAction("reactivate")}>
              <RotateCcw aria-hidden="true" />
              Reactivate
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setAction("suspend")}
            >
              <Ban aria-hidden="true" />
              Suspend
            </DropdownMenuItem>
          )}
          {canDelete && (
            <DropdownMenuItem
              variant="destructive"
              onClick={() => setAction("delete")}
            >
              <Trash2 aria-hidden="true" />
              Delete
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <AgentConfirmDialog
        agent={agent}
        action={action}
        onClose={() => setAction(null)}
        onPasswordReset={setPassword}
        onDeleted={onDeleted}
      />
      <TemporaryPasswordDialog
        password={password}
        agentName={name}
        onClose={() => setPassword(null)}
      />
    </>
  );
}

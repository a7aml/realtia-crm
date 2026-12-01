"use client";

import { ListChecks, Plus } from "lucide-react";
import { useId, useState } from "react";
import { EmptyState } from "@/components/data-states";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import type { RecordType } from "@/features/documents/types";
import { useTaskList } from "../hooks/use-tasks";
import type { TasksMode } from "../types";
import { TaskFormSheet } from "./task-form-sheet";
import { TaskList } from "./task-list";

/** The Tasks section of a client, owner, property or deal page (§4). */
export function RecordTasks({
  recordType,
  recordId,
  recordLabel,
  mode,
}: {
  recordType: RecordType;
  recordId: string;
  recordLabel: string;
  mode: TasksMode;
}) {
  const headingId = useId();
  const switchId = useId();
  const [showDone, setShowDone] = useState(false);
  const [adding, setAdding] = useState(false);
  const list = useTaskList({
    record: { type: recordType, id: recordId },
    includeClosed: showDone,
  });
  const first = list.data?.pages[0];
  const canAdd = first?.canAdd === true;
  // Another agent's shared listing: nothing of theirs to show or add.
  if (first && !canAdd && first.total === 0 && !showDone && mode === "agent") {
    return null;
  }

  return (
    <section
      aria-labelledby={headingId}
      className="flex max-w-3xl flex-col gap-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id={headingId} className="text-lg font-semibold">
          Tasks
        </h2>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <Checkbox
              id={switchId}
              checked={showDone}
              onCheckedChange={(checked) => setShowDone(checked === true)}
            />
            <Label htmlFor={switchId} className="text-sm font-normal">
              Show done
            </Label>
          </div>
          {canAdd && (
            <Button variant="outline" onClick={() => setAdding(true)}>
              <Plus aria-hidden="true" />
              Add task
            </Button>
          )}
        </div>
      </div>
      <div aria-live="polite" aria-busy={list.isFetching}>
        {first && first.total === 0 ? (
          <EmptyState
            icon={ListChecks}
            title={showDone ? "No tasks" : "No open tasks"}
            description={
              canAdd
                ? "Add follow-ups for this record, like a call or a document to chase."
                : "Tasks for this record appear here."
            }
          />
        ) : (
          <TaskList list={list} mode={mode} label="tasks" showRecord={false} />
        )}
      </div>
      {canAdd && (
        <TaskFormSheet
          open={adding}
          onOpenChange={setAdding}
          record={{ type: recordType, id: recordId, label: recordLabel }}
        />
      )}
    </section>
  );
}

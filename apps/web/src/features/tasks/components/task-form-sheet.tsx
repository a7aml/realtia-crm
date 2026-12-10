"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { X } from "lucide-react";
import { useEffect } from "react";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import {
  RECORD_TYPE_LABELS,
  type RecordType,
} from "@/features/documents/types";
import { fromInputParts, toInputParts } from "@/features/viewings/calendar";
import { describeTaskError } from "../error-messages";
import { useCreateTask, useUpdateTask } from "../hooks/use-tasks";
import {
  PRIORITY_LABELS,
  type Task,
  type TaskInput,
  type TaskPriority,
} from "../types";

/** tasks.md §1: the time proposed when only a date is picked. */
const DEFAULT_TIME = "09:00";

// Same limits as the API, which re-checks everything.
const schema = z.object({
  title: z
    .string()
    .trim()
    .min(1, "Enter a title.")
    .max(200, "Use at most 200 characters."),
  description: z.string().trim().max(2000, "Use at most 2000 characters."),
  date: z.string(),
  time: z.string(),
  priority: z.enum(["LOW", "MEDIUM", "HIGH"]),
  /** Editing: remove the record link (a General task). */
  unlink: z.boolean(),
});
type Values = z.infer<typeof schema>;

const PRIORITY_ITEMS = Object.entries(PRIORITY_LABELS).map(
  ([value, label]) => ({ value, label }),
);

function toValues(task: Task | undefined): Values {
  const due = task?.dueAt ? toInputParts(new Date(task.dueAt)) : null;
  return {
    title: task?.title ?? "",
    description: task?.description ?? "",
    date: due?.date ?? "",
    time: due?.time ?? "",
    priority: task?.priority ?? "MEDIUM",
    unlink: false,
  };
}

interface TaskFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this task; create one when undefined. */
  task?: Task;
  /** A new task's record (record pages); none makes a General task. */
  record?: { type: RecordType; id: string; label: string };
}

/** Add or edit a task without leaving the page (tasks.md §4). */
export function TaskFormSheet({
  open,
  onOpenChange,
  task,
  record,
}: TaskFormSheetProps) {
  const isEdit = task !== undefined;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(task),
  });
  const create = useCreateTask();
  const update = useUpdateTask();
  const mutation = isEdit ? update : create;
  const unlinked = useWatch({ control: form.control, name: "unlink" });
  const link = isEdit ? (unlinked ? null : task.record) : (record ?? null);
  const { errors } = form.formState;

  useEffect(() => {
    if (open) {
      form.reset(toValues(task));
      create.reset();
      update.reset();
    }
    // Reset when the sheet opens or another task is edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, task]);

  const submit = form.handleSubmit((values) => {
    const input: TaskInput = {
      title: values.title,
      description: values.description || null,
      dueAt: values.date
        ? fromInputParts(values.date, values.time || DEFAULT_TIME)
        : null,
      priority: values.priority as TaskPriority,
    };
    const onSuccess = (saved: Task) => {
      toast.success(isEdit ? "Task updated" : `Task added: ${saved.title}`);
      onOpenChange(false);
    };
    if (isEdit) {
      update.mutate(
        {
          id: task.id,
          changes: { ...input, ...(unlinked ? { record: null } : {}) },
        },
        { onSuccess },
      );
    } else {
      create.mutate(
        {
          ...input,
          record: record ? { type: record.type, id: record.id } : null,
        },
        { onSuccess },
      );
    }
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{isEdit ? "Edit task" : "New task"}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? "Change what needs doing, when, or how urgent it is."
              : "Something you need to do. It is assigned to you."}
          </SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
          {mutation.error ? (
            <FormError error={describeTaskError(mutation.error)} />
          ) : null}
          <FieldGroup>
            <Field data-invalid={Boolean(errors.title)}>
              <FieldLabel htmlFor="task-title">Title</FieldLabel>
              <Input
                id="task-title"
                autoComplete="off"
                maxLength={200}
                aria-invalid={Boolean(errors.title)}
                {...form.register("title")}
              />
              <FieldError errors={[errors.title]} />
            </Field>
            <Field data-invalid={Boolean(errors.description)}>
              <FieldLabel htmlFor="task-description">
                Notes (optional)
              </FieldLabel>
              <Textarea
                id="task-description"
                rows={3}
                aria-invalid={Boolean(errors.description)}
                {...form.register("description")}
              />
              <FieldError errors={[errors.description]} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="task-date">Due date</FieldLabel>
                <Input id="task-date" type="date" {...form.register("date")} />
              </Field>
              <Field>
                <FieldLabel htmlFor="task-time">Time</FieldLabel>
                <Input
                  id="task-time"
                  type="time"
                  step={300}
                  {...form.register("time")}
                />
              </Field>
            </div>
            <FieldDescription>
              Leave the date empty for no due date. Without a time, it is due at
              9:00 am.
            </FieldDescription>
            <Field>
              <FieldLabel htmlFor="task-priority">Priority</FieldLabel>
              <Controller
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <Select
                    items={PRIORITY_ITEMS}
                    value={field.value}
                    onValueChange={(next) => field.onChange(String(next))}
                  >
                    <SelectTrigger id="task-priority" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {PRIORITY_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <Field>
              <FieldLabel>Linked to</FieldLabel>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span>
                  {link
                    ? `${RECORD_TYPE_LABELS[link.type]}: ${link.label}`
                    : "General (no record)"}
                </span>
                {isEdit && link && task.canEdit && (
                  <Button
                    type="button"
                    variant="ghost"
                    onClick={() =>
                      form.setValue("unlink", true, { shouldDirty: true })
                    }
                  >
                    <X aria-hidden="true" />
                    Remove link
                  </Button>
                )}
              </div>
              {!isEdit && !record && (
                <FieldDescription>
                  To link a client, owner, property or deal, add the task from
                  its page.
                </FieldDescription>
              )}
            </Field>
          </FieldGroup>
          <SheetFooter className="px-0">
            <SubmitButton isPending={mutation.isPending}>
              {isEdit ? "Save" : "Add task"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

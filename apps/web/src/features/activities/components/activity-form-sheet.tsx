"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "@/lib/toast";
import { z } from "zod";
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
import type { RecordType } from "@/features/documents/types";
import { fromInputParts, toInputParts } from "@/features/viewings/calendar";
import { describeActivityError } from "../error-messages";
import { useLogActivity, useUpdateActivity } from "../hooks/use-activities";
import {
  ACTIVITY_LABELS,
  type Activity,
  type ActivityInput,
  type ActivityType,
} from "../types";

// Same rules as the API, which re-checks everything (activities.md §1).
const schema = z
  .object({
    type: z.enum([
      "CALL",
      "EMAIL",
      "MEETING",
      "NOTE",
      "MESSAGE",
      "WHATSAPP",
      "SMS",
    ]),
    date: z.string().min(1, "Choose the day."),
    time: z.string().min(1, "Choose the time."),
    subject: z.string().trim().max(200, "Use at most 200 characters."),
    body: z.string().trim().max(5000, "Use at most 5000 characters."),
  })
  .superRefine((values, context) => {
    if (values.type === "NOTE" && !values.body) {
      context.addIssue({
        code: "custom",
        path: ["body"],
        message: "Write the note.",
      });
    }
    if (
      values.date &&
      values.time &&
      new Date(`${values.date}T${values.time}:00`).getTime() > Date.now()
    ) {
      context.addIssue({
        code: "custom",
        path: ["time"],
        message: "Pick a time that has passed. To plan something, add a task.",
      });
    }
  });
type Values = z.infer<typeof schema>;

const TYPE_ITEMS = Object.entries(ACTIVITY_LABELS).map(([value, label]) => ({
  value,
  label,
}));

function toValues(activity: Activity | undefined): Values {
  const when = toInputParts(
    activity ? new Date(activity.occurredAt) : new Date(),
  );
  return {
    type: activity?.type ?? "CALL",
    date: when.date,
    time: when.time,
    subject: activity?.subject ?? "",
    body: activity?.body ?? "",
  };
}

interface ActivityFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this activity; log a new one on `record` when undefined. */
  activity?: Activity;
  record?: { type: RecordType; id: string; label: string };
}

/** Log a call, email, meeting or note, or fix one within 24 hours. */
export function ActivityFormSheet({
  open,
  onOpenChange,
  activity,
  record,
}: ActivityFormSheetProps) {
  const isEdit = activity !== undefined;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(activity),
  });
  const create = useLogActivity();
  const update = useUpdateActivity();
  const mutation = isEdit ? update : create;
  const { errors } = form.formState;

  useEffect(() => {
    if (open) {
      form.reset(toValues(activity));
      create.reset();
      update.reset();
    }
    // Reset when the sheet opens or another activity is edited.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, activity]);

  const submit = form.handleSubmit((values) => {
    const input: ActivityInput = {
      type: values.type as ActivityType,
      subject: values.subject || null,
      body: values.body || null,
      occurredAt: fromInputParts(values.date, values.time),
    };
    const onSuccess = () => {
      toast.success(isEdit ? "Activity updated" : "Activity logged");
      onOpenChange(false);
    };
    if (isEdit) {
      update.mutate({ id: activity.id, changes: input }, { onSuccess });
    } else if (record) {
      create.mutate(
        { ...input, record: { type: record.type, id: record.id } },
        { onSuccess },
      );
    }
  });

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{isEdit ? "Edit activity" : "Log activity"}</SheetTitle>
          <SheetDescription>
            {isEdit
              ? "You can change it for 24 hours after logging it."
              : `Something that happened with ${record?.label ?? "this record"}. Nothing is sent.`}
          </SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
          {mutation.error ? (
            <FormError error={describeActivityError(mutation.error)} />
          ) : null}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="activity-type">Type</FieldLabel>
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Select
                    items={TYPE_ITEMS}
                    value={field.value}
                    onValueChange={(next) => field.onChange(String(next))}
                  >
                    <SelectTrigger id="activity-type" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TYPE_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field data-invalid={Boolean(errors.date)}>
                <FieldLabel htmlFor="activity-date">Day</FieldLabel>
                <Input
                  id="activity-date"
                  type="date"
                  aria-invalid={Boolean(errors.date)}
                  {...form.register("date")}
                />
                <FieldError errors={[errors.date]} />
              </Field>
              <Field data-invalid={Boolean(errors.time)}>
                <FieldLabel htmlFor="activity-time">Time</FieldLabel>
                <Input
                  id="activity-time"
                  type="time"
                  aria-invalid={Boolean(errors.time)}
                  {...form.register("time")}
                />
              </Field>
            </div>
            {errors.time && <FieldError errors={[errors.time]} />}
            <Field data-invalid={Boolean(errors.subject)}>
              <FieldLabel htmlFor="activity-subject">
                Subject (optional)
              </FieldLabel>
              <Input
                id="activity-subject"
                autoComplete="off"
                maxLength={200}
                aria-invalid={Boolean(errors.subject)}
                {...form.register("subject")}
              />
              <FieldError errors={[errors.subject]} />
            </Field>
            <Field data-invalid={Boolean(errors.body)}>
              <FieldLabel htmlFor="activity-body">Details</FieldLabel>
              <Textarea
                id="activity-body"
                rows={5}
                aria-invalid={Boolean(errors.body)}
                {...form.register("body")}
              />
              <FieldDescription>Required for a note.</FieldDescription>
              <FieldError errors={[errors.body]} />
            </Field>
          </FieldGroup>
          <SheetFooter className="px-0">
            <SubmitButton isPending={mutation.isPending}>
              {isEdit ? "Save" : "Log activity"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

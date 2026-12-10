"use client";

import { type FormEvent, useState } from "react";
import { toast } from "@/lib/toast";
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
import { useClientList } from "@/features/clients/hooks/use-clients";
import { usePropertyList } from "@/features/properties/hooks/use-properties";
import { ApiError } from "@/lib/api-error";
import { fromInputParts, toInputParts } from "../calendar";
import { describeViewingError } from "../error-messages";
import { useCreateViewing, useRescheduleViewing } from "../hooks/use-viewings";
import { personName, type Viewing } from "../types";

const DURATIONS = Array.from({ length: 12 }, (_, index) => (index + 1) * 15);
const BOOKABLE = new Set(["AVAILABLE", "RESERVED", "UNDER_OFFER"]);
const MAX_OPTIONS = 100;

interface Values {
  clientId: string;
  propertyId: string;
  date: string;
  time: string;
  durationMinutes: string;
  notes: string;
}

/** The next whole hour, as a sensible default slot. */
function nextHour(): Date {
  const date = new Date();
  date.setHours(date.getHours() + 1, 0, 0, 0);
  return date;
}

function initialValues(
  viewing: Viewing | undefined,
  defaults: Partial<Pick<Values, "clientId" | "propertyId">>,
): Values {
  const start = viewing ? new Date(viewing.scheduledAt) : nextHour();
  return {
    clientId: defaults.clientId ?? "",
    propertyId: defaults.propertyId ?? "",
    ...toInputParts(start),
    durationMinutes: String(viewing?.durationMinutes ?? 30),
    notes: "",
  };
}

function useOptions(enabled: boolean) {
  const clients = useClientList({
    page: 1,
    pageSize: MAX_OPTIONS,
    search: "",
    status: "ALL",
    intent: "ALL",
    leadSourceId: "",
    agentId: "ALL",
    sort: "name",
    order: "asc",
  });
  const properties = usePropertyList({
    page: 1,
    pageSize: MAX_OPTIONS,
    search: "",
    status: "ALL",
    listingType: "ALL",
    propertyType: "ALL",
    minPrice: "",
    maxPrice: "",
    district: "",
    minBedrooms: "",
    listing: "all",
    agentId: "ALL",
    sort: "createdAt",
    order: "desc",
  });
  if (!enabled) return { clients: [], properties: [] };
  return {
    clients: (clients.data?.items ?? [])
      .filter(
        (client) => client.status === "LEAD" || client.status === "ACTIVE",
      )
      .map((client) => ({ value: client.id, label: personName(client) })),
    // Open listings only: own or other agents' shared ones (viewings.md §3).
    properties: (properties.data?.items ?? [])
      .filter((property) => BOOKABLE.has(property.status))
      .map((property) => ({
        value: property.id,
        label: property.isMine ? property.title : `${property.title} (shared)`,
      })),
  };
}

function Choice({
  id,
  label,
  items,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        value={value || null}
        onValueChange={(next) => onChange(String(next))}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={Boolean(error)}>
          <SelectValue placeholder="Choose…" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <FieldError errors={[error ? { message: error } : undefined]} />
    </Field>
  );
}

interface ViewingFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Reschedule this viewing; book a new one when undefined. */
  viewing?: Viewing;
  /** Pre-chosen client or listing (from their detail pages). */
  defaults?: Partial<Pick<Values, "clientId" | "propertyId">>;
}

/** Mounted only while the sheet is open, so every opening starts fresh. */
function ViewingForm({
  viewing,
  defaults = {},
  onDone,
}: Omit<ViewingFormSheetProps, "open" | "onOpenChange"> & {
  onDone: () => void;
}) {
  const isReschedule = viewing !== undefined;
  const [values, setValues] = useState<Values>(() =>
    initialValues(viewing, defaults),
  );
  const [localErrors, setLocalErrors] = useState<
    Partial<Record<keyof Values, string>>
  >({});
  const options = useOptions(!isReschedule);
  const create = useCreateViewing();
  const reschedule = useRescheduleViewing(viewing?.id ?? "");
  const mutation = isReschedule ? reschedule : create;
  const apiField =
    mutation.error instanceof ApiError
      ? Object.fromEntries(
          mutation.error.details.map((d) => [d.field, d.message]),
        )
      : {};

  const set = (field: keyof Values) => (value: string) =>
    setValues((current) => ({ ...current, [field]: value }));
  const errorFor = (field: keyof Values) =>
    localErrors[field] ?? apiField[field];

  function submit(event: FormEvent) {
    event.preventDefault();
    const missing: Partial<Record<keyof Values, string>> = {};
    if (!isReschedule && !values.clientId)
      missing.clientId = "Choose the client.";
    if (!isReschedule && !values.propertyId)
      missing.propertyId = "Choose the listing.";
    if (!values.date) missing.date = "Choose the day.";
    if (!values.time) missing.time = "Choose the time.";
    setLocalErrors(missing);
    if (Object.keys(missing).length > 0) return;
    const scheduledAt = fromInputParts(values.date, values.time);
    const durationMinutes = Number(values.durationMinutes);
    const done = (message: string) => () => {
      toast.success(message);
      onDone();
    };
    if (isReschedule) {
      reschedule.mutate(
        { scheduledAt, durationMinutes },
        { onSuccess: done("Viewing rescheduled") },
      );
    } else {
      create.mutate(
        {
          clientId: values.clientId,
          propertyId: values.propertyId,
          scheduledAt,
          durationMinutes,
          notes: values.notes.trim() || null,
        },
        { onSuccess: done("Viewing booked") },
      );
    }
  }

  // Slot problems (past, clash) concern day and time together: one message.
  const showFormError =
    mutation.error &&
    Object.keys(apiField).every((field) => field === "scheduledAt");
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
      {showFormError && (
        <FormError error={describeViewingError(mutation.error)} />
      )}
      <FieldGroup>
        {!isReschedule && (
          <>
            <Choice
              id="clientId"
              label="Client"
              items={options.clients}
              value={values.clientId}
              onChange={set("clientId")}
              error={errorFor("clientId")}
            />
            <Choice
              id="propertyId"
              label="Listing"
              items={options.properties}
              value={values.propertyId}
              onChange={set("propertyId")}
              error={errorFor("propertyId")}
            />
          </>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={Boolean(errorFor("date"))}>
            <FieldLabel htmlFor="date">Day</FieldLabel>
            <Input
              id="date"
              type="date"
              value={values.date}
              onChange={(event) => set("date")(event.target.value)}
            />
            <FieldError
              errors={[
                errorFor("date") ? { message: errorFor("date") } : undefined,
              ]}
            />
          </Field>
          <Field data-invalid={Boolean(localErrors.time)}>
            <FieldLabel htmlFor="time">Time</FieldLabel>
            <Input
              id="time"
              type="time"
              step={900}
              value={values.time}
              onChange={(event) => set("time")(event.target.value)}
            />
            <FieldError
              errors={[
                localErrors.time ? { message: localErrors.time } : undefined,
              ]}
            />
          </Field>
        </div>
        <Choice
          id="durationMinutes"
          label="Length"
          items={DURATIONS.map((minutes) => ({
            value: String(minutes),
            label: `${minutes} minutes`,
          }))}
          value={values.durationMinutes}
          onChange={set("durationMinutes")}
        />
        {!isReschedule && (
          <Field>
            <FieldLabel htmlFor="notes">Notes (optional)</FieldLabel>
            <Textarea
              id="notes"
              rows={3}
              maxLength={2000}
              value={values.notes}
              onChange={(event) => set("notes")(event.target.value)}
            />
            <FieldDescription>Only you and admins see these.</FieldDescription>
          </Field>
        )}
      </FieldGroup>
      <SheetFooter className="flex-row justify-end px-0">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton isPending={mutation.isPending}>
          {isReschedule ? "Reschedule" : "Book viewing"}
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}

/** Book or reschedule a viewing without leaving the page (viewings.md §7). */
export function ViewingFormSheet({
  open,
  onOpenChange,
  viewing,
  defaults,
}: ViewingFormSheetProps) {
  const isReschedule = viewing !== undefined;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {isReschedule ? "Reschedule viewing" : "Book a viewing"}
          </SheetTitle>
          <SheetDescription>
            {isReschedule
              ? `${viewing.property.title}${viewing.client ? ` with ${personName(viewing.client)}` : ""}.`
              : "For one of your clients, on your listing or another agent's open listing."}
          </SheetDescription>
        </SheetHeader>
        {open && (
          <ViewingForm
            viewing={viewing}
            defaults={defaults}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

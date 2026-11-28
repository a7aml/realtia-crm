"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";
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
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { formatPhone } from "@/lib/format";
import { describeClientError, fieldErrors } from "../error-messages";
import {
  useClient,
  useCreateClient,
  useLeadSources,
  useUpdateClient,
} from "../hooks/use-clients";
import {
  type ClientFormValues,
  clientFormSchema,
} from "../schemas/client-schema";
import {
  type ClientDetail,
  type ClientInput,
  type ClientIntent,
  clientName,
  INTENT_LABELS,
} from "../types";

const EMPTY: ClientFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  intent: "BUY",
  leadSourceId: "",
  notes: "",
};

function toValues(client: ClientDetail | undefined): ClientFormValues {
  if (!client) return EMPTY;
  return {
    firstName: client.firstName,
    lastName: client.lastName,
    email: client.email ?? "",
    phone: client.phone ? formatPhone(client.phone) : "",
    intent: client.intent,
    leadSourceId: client.leadSource?.id ?? "",
    notes: client.notes ?? "",
  };
}

function toInput(values: ClientFormValues): ClientInput {
  return {
    firstName: values.firstName,
    lastName: values.lastName,
    email: values.email || null,
    phone: values.phone || null,
    intent: values.intent,
    leadSourceId: values.leadSourceId,
    notes: values.notes || null,
  };
}

interface ClientFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this client (loaded in full first); create one when undefined. */
  client?: { id: string; firstName: string; lastName: string };
}

/** Create or edit a client without leaving the page (design rules §5). */
export function ClientFormSheet({
  open,
  onOpenChange,
  client,
}: ClientFormSheetProps) {
  const isEdit = client !== undefined;
  const detail = useClient(client?.id ?? "", open && isEdit);
  const source = isEdit ? detail.data : undefined;
  const isLoading = isEdit && !detail.data;
  const sources = useLeadSources();
  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientFormSchema),
    defaultValues: toValues(source),
  });
  const create = useCreateClient();
  const update = useUpdateClient(client?.id ?? "");
  const mutation = isEdit ? update : create;
  const { errors } = form.formState;
  const apiErrors = fieldErrors(mutation.error);

  useEffect(() => {
    if (open) {
      form.reset(toValues(source));
      create.reset();
      update.reset();
    }
    // Reset when the sheet opens or the record arrives.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source]);

  // New choices come from active sources, in the admin's order; a retired
  // one stays on its client (lead-sources.md).
  const sourceItems = (sources.data ?? [])
    .filter((item) => item.isActive || item.id === source?.leadSource?.id)
    .map((item) => ({ value: item.id, label: item.name }));
  const intentItems = Object.entries(INTENT_LABELS).map(([value, label]) => ({
    value,
    label,
  }));

  const onSuccess = (saved: ClientDetail | void) => {
    if (saved)
      toast.success(`${clientName(saved)} ${isEdit ? "updated" : "added"}`);
    onOpenChange(false);
  };
  const submit = form.handleSubmit((values) => {
    const input = toInput(values);
    if (!isEdit) {
      create.mutate(input, { onSuccess });
      return;
    }
    const dirty = form.formState.dirtyFields;
    const changes = Object.fromEntries(
      Object.entries(input).filter(
        ([field]) => dirty[field as keyof ClientFormValues],
      ),
    );
    if (Object.keys(changes).length === 0) onOpenChange(false);
    else update.mutate(changes, { onSuccess });
  });

  const text = (
    name: "firstName" | "lastName" | "email" | "phone",
    label: string,
    extra: { type?: string; inputMode?: "email" | "tel"; hint?: string } = {},
  ) => {
    const message = errors[name]?.message ?? apiErrors[name];
    return (
      <Field data-invalid={Boolean(message)}>
        <FieldLabel htmlFor={name}>{label}</FieldLabel>
        <Input
          id={name}
          autoComplete="off"
          type={extra.type}
          inputMode={extra.inputMode}
          aria-invalid={Boolean(message)}
          {...form.register(name)}
        />
        {extra.hint && <FieldDescription>{extra.hint}</FieldDescription>}
        <FieldError errors={[message ? { message } : undefined]} />
      </Field>
    );
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {isEdit ? `Edit ${clientName(client)}` : "New client"}
          </SheetTitle>
          <SheetDescription>
            A buyer or renter. Enter an email or a phone number, or both.
          </SheetDescription>
        </SheetHeader>
        {isLoading && !detail.error && (
          <div
            className="flex flex-col gap-4 px-4"
            aria-busy="true"
            aria-label="Loading client"
          >
            {Array.from({ length: 5 }, (_, index) => (
              <Skeleton key={index} className="h-10 w-full" />
            ))}
          </div>
        )}
        {detail.error && (
          <div className="px-4">
            <FormError error={describeClientError(detail.error)} />
          </div>
        )}
        <form
          noValidate
          onSubmit={submit}
          hidden={isLoading}
          className="flex flex-col gap-6 px-4"
        >
          {mutation.error && Object.keys(apiErrors).length === 0 && (
            <FormError error={describeClientError(mutation.error)} />
          )}
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              {text("firstName", "First name")}
              {text("lastName", "Last name")}
            </div>
            {text("email", "Email", { type: "email", inputMode: "email" })}
            {text("phone", "Phone", {
              type: "tel",
              inputMode: "tel",
              hint: "Without a country code, it is read as a Singapore number.",
            })}
            {(["intent", "leadSourceId"] as const).map((name) => (
              <Field key={name}>
                <FieldLabel htmlFor={name}>
                  {name === "intent" ? "Looking for" : "Lead source"}
                </FieldLabel>
                <Controller
                  control={form.control}
                  name={name}
                  render={({ field }) => {
                    const items = name === "intent" ? intentItems : sourceItems;
                    return (
                      <Select
                        items={items}
                        value={field.value || null}
                        onValueChange={(next) =>
                          field.onChange(String(next) as ClientIntent)
                        }
                      >
                        <SelectTrigger
                          id={name}
                          className="w-full"
                          aria-invalid={Boolean(
                            errors[name] ?? apiErrors[name],
                          )}
                        >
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
                    );
                  }}
                />
                <FieldError
                  errors={[
                    (errors[name]?.message ?? apiErrors[name])
                      ? { message: errors[name]?.message ?? apiErrors[name] }
                      : undefined,
                  ]}
                />
              </Field>
            ))}
            <Field data-invalid={Boolean(errors.notes)}>
              <FieldLabel htmlFor="notes">Notes (optional)</FieldLabel>
              <Textarea id="notes" rows={4} {...form.register("notes")} />
              <FieldError errors={[errors.notes]} />
            </Field>
          </FieldGroup>
          <SheetFooter className="flex-row justify-end px-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <SubmitButton isPending={mutation.isPending}>
              {isEdit ? "Save changes" : "Add client"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

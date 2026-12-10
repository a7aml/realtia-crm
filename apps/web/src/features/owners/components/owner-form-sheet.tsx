"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import {
  Controller,
  useForm,
  type UseFormRegisterReturn,
} from "react-hook-form";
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
import { Skeleton } from "@/components/ui/skeleton";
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
import { ApiError } from "@/lib/api-error";
import { formatPhone } from "@/lib/format";
import { describeOwnerError, FIELD_FOR_CODE } from "../error-messages";
import { useCreateOwner, useOwner, useUpdateOwner } from "../hooks/use-owners";
import { type OwnerFormValues, ownerFormSchema } from "../schemas/owner-schema";
import {
  OWNER_TYPE_LABELS,
  type OwnerFormSource,
  type OwnerInput,
  type OwnerType,
  ownerName,
} from "../types";

const TYPE_ITEMS = (Object.keys(OWNER_TYPE_LABELS) as OwnerType[]).map(
  (value) => ({ value, label: OWNER_TYPE_LABELS[value] }),
);

const EMPTY: OwnerFormValues = {
  type: "LANDLORD",
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  notes: "",
};

function toValues(owner: OwnerFormSource | undefined): OwnerFormValues {
  if (!owner) return EMPTY;
  return {
    type: owner.type,
    firstName: owner.firstName,
    lastName: owner.lastName,
    email: owner.email ?? "",
    phone: owner.phone ? formatPhone(owner.phone) : "",
    notes: owner.notes ?? "",
  };
}

/** Empty optional fields are sent as null, which clears them. */
function toInput(values: OwnerFormValues): OwnerInput {
  return {
    type: values.type,
    firstName: values.firstName,
    lastName: values.lastName,
    email: values.email || null,
    phone: values.phone || null,
    notes: values.notes || null,
  };
}

/** Only the fields the user changed, so an edit never touches the rest. */
function changedFields(
  input: OwnerInput,
  dirty: Partial<Record<keyof OwnerFormValues, unknown>>,
): Partial<OwnerInput> {
  return Object.fromEntries(
    Object.entries(input).filter(([field]) => dirty[field as keyof OwnerInput]),
  );
}

function FormSkeleton() {
  return (
    <div
      className="flex flex-col gap-4 px-4"
      aria-busy="true"
      aria-label="Loading owner"
    >
      {Array.from({ length: 5 }, (_, index) => (
        <Skeleton key={index} className="h-10 w-full" />
      ))}
    </div>
  );
}

interface TextFieldProps {
  id: keyof OwnerFormValues;
  label: string;
  error?: { message?: string };
  hint?: string;
  registration: UseFormRegisterReturn;
  type?: string;
  inputMode?: "email" | "tel";
}

function TextField({
  id,
  label,
  error,
  hint,
  registration,
  ...input
}: TextFieldProps) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Input
        id={id}
        autoComplete="off"
        aria-invalid={Boolean(error)}
        {...input}
        {...registration}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError errors={[error]} />
    </Field>
  );
}

interface OwnerFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /**
   * Edit this owner; create a new one when undefined. The full record is
   * loaded first, as list rows do not carry every field (e.g. notes).
   */
  owner?: OwnerFormSource;
}

/** Create or edit an owner without leaving the page (design rules §5). */
export function OwnerFormSheet({
  open,
  onOpenChange,
  owner,
}: OwnerFormSheetProps) {
  const isEdit = owner !== undefined;
  const detail = useOwner(owner?.id ?? "", open && isEdit);
  const source = isEdit ? detail.data : undefined;
  const isLoading = isEdit && !detail.data;
  const form = useForm<OwnerFormValues>({
    resolver: zodResolver(ownerFormSchema),
    defaultValues: toValues(source),
  });
  const create = useCreateOwner();
  const update = useUpdateOwner(owner?.id ?? "");
  const mutation = isEdit ? update : create;
  const { errors } = form.formState;

  useEffect(() => {
    if (open) {
      form.reset(toValues(source));
      create.reset();
      update.reset();
    }
    // Reset when the sheet opens or the record arrives, not on every render
    // of the mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, source]);

  const onError = (error: unknown) => {
    const field =
      error instanceof ApiError ? FIELD_FOR_CODE[error.code] : undefined;
    if (field)
      form.setError(field, { message: describeOwnerError(error).message });
  };
  const onSuccess = (saved: { firstName: string; lastName: string }) => {
    toast.success(`${ownerName(saved)} ${isEdit ? "updated" : "added"}`);
    onOpenChange(false);
  };

  const submit = form.handleSubmit((values) => {
    const input = toInput(values);
    if (!isEdit) {
      create.mutate(input, { onSuccess, onError });
      return;
    }
    const changes = changedFields(input, form.formState.dirtyFields);
    if (Object.keys(changes).length === 0) {
      onOpenChange(false);
      return;
    }
    update.mutate(changes, { onSuccess, onError });
  });

  const showFormError =
    mutation.error !== null &&
    !(
      mutation.error instanceof ApiError && FIELD_FOR_CODE[mutation.error.code]
    );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {isEdit ? `Edit ${ownerName(owner)}` : "New owner"}
          </SheetTitle>
          <SheetDescription>
            A landlord or seller whose properties you list. Enter an email or a
            phone number, or both.
          </SheetDescription>
        </SheetHeader>
        {detail.error && (
          <div className="px-4">
            <FormError error={describeOwnerError(detail.error)} />
          </div>
        )}
        {isLoading && !detail.error && <FormSkeleton />}
        <form
          noValidate
          onSubmit={submit}
          hidden={isLoading}
          className="flex flex-col gap-6 px-4"
        >
          {showFormError && (
            <FormError error={describeOwnerError(mutation.error)} />
          )}
          <FieldGroup>
            <Field data-invalid={Boolean(errors.type)}>
              <FieldLabel htmlFor="type">Type</FieldLabel>
              <Controller
                control={form.control}
                name="type"
                render={({ field }) => (
                  <Select
                    items={TYPE_ITEMS}
                    value={field.value}
                    onValueChange={(next) => field.onChange(next as OwnerType)}
                  >
                    <SelectTrigger id="type" className="w-full">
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
              <FieldError errors={[errors.type]} />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="firstName"
                label="First name"
                error={errors.firstName}
                registration={form.register("firstName")}
              />
              <TextField
                id="lastName"
                label="Last name"
                error={errors.lastName}
                registration={form.register("lastName")}
              />
            </div>
            <TextField
              id="email"
              label="Email"
              type="email"
              inputMode="email"
              error={errors.email}
              registration={form.register("email")}
            />
            <TextField
              id="phone"
              label="Phone"
              type="tel"
              inputMode="tel"
              error={errors.phone}
              hint="Without a country code, it is read as a Singapore number."
              registration={form.register("phone")}
            />
            <Field data-invalid={Boolean(errors.notes)}>
              <FieldLabel htmlFor="notes">Notes (optional)</FieldLabel>
              <Textarea
                id="notes"
                rows={4}
                aria-invalid={Boolean(errors.notes)}
                {...form.register("notes")}
              />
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
              {isEdit ? "Save changes" : "Add owner"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

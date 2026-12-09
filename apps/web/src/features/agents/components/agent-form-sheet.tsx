"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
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
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { FormError } from "@/features/auth/components/form-error";
import { PasswordInput } from "@/features/auth/components/password-input";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { ApiError } from "@/lib/api-error";
import { describeAgentError, FIELD_FOR_CODE } from "../error-messages";
import { useCreateAgent, useUpdateAgent } from "../hooks/use-agents";
import { type AgentFormValues, agentFormSchema } from "../schemas/agent-schema";
import { type AgentInput, type AgentProfile, agentName } from "../types";

const EMPTY: AgentFormValues = {
  firstName: "",
  lastName: "",
  email: "",
  phone: "",
  licenseNumber: "",
  saleCommissionRate: "",
  rentalCommissionRate: "",
  temporaryPassword: "",
};

function toValues(agent: AgentProfile | undefined): AgentFormValues {
  if (!agent) return EMPTY;
  return {
    firstName: agent.firstName,
    lastName: agent.lastName,
    email: agent.email,
    phone: agent.phone ?? "",
    licenseNumber: agent.licenseNumber ?? "",
    saleCommissionRate: agent.saleCommissionRate
      ? String(Number(agent.saleCommissionRate))
      : "",
    rentalCommissionRate: agent.rentalCommissionRate
      ? String(Number(agent.rentalCommissionRate))
      : "",
    temporaryPassword: "",
  };
}

function toInput(values: AgentFormValues): AgentInput {
  return {
    firstName: values.firstName,
    lastName: values.lastName,
    email: values.email,
    phone: values.phone,
    licenseNumber: values.licenseNumber || null,
    saleCommissionRate: Number(values.saleCommissionRate),
    rentalCommissionRate: Number(values.rentalCommissionRate),
  };
}

interface AgentFormSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Edit this agent; create a new one when undefined. */
  agent?: AgentProfile;
  /** Called after a create with the one-time password. */
  onCreated?: (name: string, temporaryPassword: string) => void;
}

interface TextFieldProps {
  id: keyof AgentFormValues;
  label: string;
  error?: { message?: string };
  hint?: string;
  registration: UseFormRegisterReturn;
  type?: string;
  autoComplete?: string;
  inputMode?: "email" | "tel" | "decimal";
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
        aria-invalid={Boolean(error)}
        {...input}
        {...registration}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError errors={[error]} />
    </Field>
  );
}

/** Create or edit an agent without leaving the page (design rules §5). */
export function AgentFormSheet({
  open,
  onOpenChange,
  agent,
  onCreated,
}: AgentFormSheetProps) {
  const isEdit = agent !== undefined;
  const form = useForm<AgentFormValues>({
    resolver: zodResolver(agentFormSchema),
    defaultValues: toValues(agent),
  });
  const create = useCreateAgent();
  const update = useUpdateAgent(agent?.id ?? "");
  const mutation = isEdit ? update : create;
  const { errors } = form.formState;

  useEffect(() => {
    if (open) {
      form.reset(toValues(agent));
      create.reset();
      update.reset();
    }
    // Reset only when the sheet opens, not on every render of the mutations.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, agent]);

  const onError = (error: unknown) => {
    const field =
      error instanceof ApiError ? FIELD_FOR_CODE[error.code] : undefined;
    if (field)
      form.setError(field, { message: describeAgentError(error).message });
  };

  const submit = form.handleSubmit((values) => {
    const input = toInput(values);
    if (isEdit) {
      update.mutate(input, {
        onSuccess: (saved) => {
          toast.success(`${agentName(saved)} updated`);
          onOpenChange(false);
        },
        onError,
      });
      return;
    }
    create.mutate(
      { ...input, temporaryPassword: values.temporaryPassword || undefined },
      {
        onSuccess: ({ agent: created, temporaryPassword }) => {
          onOpenChange(false);
          onCreated?.(agentName(created), temporaryPassword);
        },
        onError,
      },
    );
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
            {isEdit ? `Edit ${agentName(agent)}` : "New agent"}
          </SheetTitle>
          <SheetDescription>
            {isEdit
              ? "A new commission rate applies to future commissions only."
              : "The agent signs in with a temporary password and sets their own."}
          </SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
          {showFormError && (
            <FormError error={describeAgentError(mutation.error)} />
          )}
          <FieldGroup>
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="firstName"
                label="First name"
                autoComplete="off"
                error={errors.firstName}
                registration={form.register("firstName")}
              />
              <TextField
                id="lastName"
                label="Last name"
                autoComplete="off"
                error={errors.lastName}
                registration={form.register("lastName")}
              />
            </div>
            <TextField
              id="email"
              label="Email"
              type="email"
              inputMode="email"
              autoComplete="off"
              error={errors.email}
              hint="The agent signs in with this address."
              registration={form.register("email")}
            />
            <TextField
              id="phone"
              label="Phone"
              type="tel"
              inputMode="tel"
              autoComplete="off"
              error={errors.phone}
              registration={form.register("phone")}
            />
            <TextField
              id="licenseNumber"
              label="License number (optional)"
              autoComplete="off"
              error={errors.licenseNumber}
              registration={form.register("licenseNumber")}
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <TextField
                id="saleCommissionRate"
                label="Sale commission (%)"
                inputMode="decimal"
                autoComplete="off"
                error={errors.saleCommissionRate}
                hint="Of the sale price, e.g. 2"
                registration={form.register("saleCommissionRate")}
              />
              <TextField
                id="rentalCommissionRate"
                label="Rental commission (%)"
                inputMode="decimal"
                autoComplete="off"
                error={errors.rentalCommissionRate}
                hint="Of the monthly rent; 100 = one month"
                registration={form.register("rentalCommissionRate")}
              />
            </div>
            {!isEdit && (
              <Field data-invalid={Boolean(errors.temporaryPassword)}>
                <FieldLabel htmlFor="temporaryPassword">
                  Temporary password (optional)
                </FieldLabel>
                <PasswordInput
                  id="temporaryPassword"
                  autoComplete="new-password"
                  aria-invalid={Boolean(errors.temporaryPassword)}
                  {...form.register("temporaryPassword")}
                />
                <FieldDescription>
                  Leave empty to generate a strong one. It is shown once after
                  saving.
                </FieldDescription>
                <FieldError errors={[errors.temporaryPassword]} />
              </Field>
            )}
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
              {isEdit ? "Save changes" : "Create agent"}
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

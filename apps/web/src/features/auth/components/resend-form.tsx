"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useResendVerification } from "../hooks/use-resend-verification";
import { type ResendValues, resendSchema } from "../schemas/auth-schemas";
import { SubmitButton } from "./submit-button";

/** Asks for an email address and sends a new confirmation link. */
export function ResendForm() {
  const resend = useResendVerification();
  const form = useForm<ResendValues>({
    resolver: zodResolver(resendSchema),
    defaultValues: { email: "" },
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(({ email }) => resend.mutate(email))}
      className="flex flex-col gap-4"
    >
      <Field data-invalid={Boolean(errors.email)}>
        <FieldLabel htmlFor="resend-email">Email</FieldLabel>
        <Input
          id="resend-email"
          type="email"
          autoComplete="email"
          aria-invalid={Boolean(errors.email)}
          {...form.register("email")}
        />
        <FieldError errors={[errors.email]} />
      </Field>
      <SubmitButton isPending={resend.isPending}>Send a new link</SubmitButton>
    </form>
  );
}

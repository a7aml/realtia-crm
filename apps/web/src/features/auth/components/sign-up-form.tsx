"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { Controller, useForm } from "react-hook-form";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { ApiError, type ApiErrorDetail } from "@/lib/api-error";
import { authApi } from "../api/auth-api";
import { CURRENT_USER_KEY } from "../hooks/use-current-user";
import { describeError } from "../error-messages";
import {
  PASSWORD_MIN_LENGTH,
  type SignUpValues,
  signUpSchema,
} from "../schemas/auth-schemas";
import { FormError } from "./form-error";
import { PasswordInput } from "./password-input";
import { RolePicker } from "./role-picker";
import { landingPathFor } from "../home-path";
import { SubmitButton } from "./submit-button";

type TextField = "firstName" | "lastName" | "email";
type FormField = keyof SignUpValues;

const FORM_FIELDS = new Set<string>(Object.keys(signUpSchema.shape));

/** The API's field errors that belong to a field of this form. */
function fieldErrorsOf(
  error: unknown,
): (ApiErrorDetail & { field: FormField })[] {
  if (!(error instanceof ApiError)) return [];
  return error.details.filter(
    (detail): detail is ApiErrorDetail & { field: FormField } =>
      FORM_FIELDS.has(detail.field),
  );
}

export function SignUpForm() {
  const form = useForm<SignUpValues>({
    resolver: zodResolver(signUpSchema),
    defaultValues: { firstName: "", lastName: "", email: "", password: "" },
  });
  const router = useRouter();
  const next = useSearchParams().get("next");
  const queryClient = useQueryClient();
  const signUp = useMutation({
    mutationFn: authApi.signUp,
    // The account is signed in straight away (no email verification).
    onSuccess: (user) => {
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      // Back to where they were (e.g. a listing), else their home.
      router.replace(landingPathFor(user, next));
    },
    // Show the API's field errors (e.g. a common password) under their fields.
    onError: (error) =>
      fieldErrorsOf(error).forEach(({ field, message }) =>
        form.setError(field, { message }),
      ),
  });
  const showFormError =
    signUp.isError && fieldErrorsOf(signUp.error).length === 0;
  const { errors } = form.formState;

  const textField = (name: TextField, label: string, autoComplete: string) => (
    <Field data-invalid={Boolean(errors[name])}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name}
        type={name === "email" ? "email" : "text"}
        autoComplete={autoComplete}
        aria-invalid={Boolean(errors[name])}
        {...form.register(name)}
      />
      <FieldError errors={[errors[name]]} />
    </Field>
  );

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => signUp.mutate(values))}
      className="flex flex-col gap-6"
    >
      {showFormError && <FormError error={describeError(signUp.error)} />}
      <Controller
        name="role"
        control={form.control}
        render={({ field, fieldState }) => (
          <FieldSet data-invalid={fieldState.invalid}>
            <FieldLegend variant="label">I want to use Realtia as</FieldLegend>
            <RolePicker
              value={field.value}
              onChange={field.onChange}
              isInvalid={fieldState.invalid}
            />
            <FieldDescription>
              Agents get access from their agency&apos;s admin.
            </FieldDescription>
            <FieldError errors={[fieldState.error]} />
          </FieldSet>
        )}
      />
      <FieldGroup>
        <div className="grid gap-4 sm:grid-cols-2">
          {textField("firstName", "First name", "given-name")}
          {textField("lastName", "Last name", "family-name")}
        </div>
        {textField("email", "Email", "email")}
        <Field data-invalid={Boolean(errors.password)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput
            id="password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.password)}
            aria-describedby="password-hint"
            {...form.register("password")}
          />
          <FieldDescription id="password-hint">
            At least {PASSWORD_MIN_LENGTH} characters. A few unrelated words
            work well.
          </FieldDescription>
          <FieldError errors={[errors.password]} />
        </Field>
      </FieldGroup>
      <SubmitButton isPending={signUp.isPending || signUp.isSuccess}>
        Create account
      </SubmitButton>
    </form>
  );
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect } from "react";
import { useForm } from "react-hook-form";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { ApiError } from "@/lib/api-error";
import { authApi } from "../api/auth-api";
import { describeError } from "../error-messages";
import { landingPathFor } from "../home-path";
import { CURRENT_USER_KEY, useCurrentUser } from "../hooks/use-current-user";
import {
  type ChangePasswordValues,
  changePasswordSchema,
  PASSWORD_MIN_LENGTH,
} from "../schemas/auth-schemas";
import { FormError } from "./form-error";
import { FormSkeleton } from "./form-skeleton";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";

const FIELD_FOR_CODE: Record<string, keyof ChangePasswordValues> = {
  AUTH_CURRENT_PASSWORD_INVALID: "currentPassword",
  AUTH_PASSWORD_UNCHANGED: "newPassword",
  AUTH_WEAK_PASSWORD: "newPassword",
};

/** Sets a new password; first thing an agent does after an admin sets one. */
export function ChangePasswordForm() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const next = useSearchParams().get("next");
  const { data: user, error } = useCurrentUser();
  const isSignedOut = error instanceof ApiError && error.status === 401;
  const form = useForm<ChangePasswordValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: {
      currentPassword: "",
      newPassword: "",
      confirmPassword: "",
    },
  });
  const change = useMutation({
    mutationFn: ({ currentPassword, newPassword }: ChangePasswordValues) =>
      authApi.changePassword({ currentPassword, newPassword }),
    onSuccess: (updated) => {
      queryClient.setQueryData(CURRENT_USER_KEY, updated);
      router.replace(landingPathFor(updated, next));
    },
    onError: (failure) => {
      const field =
        failure instanceof ApiError ? FIELD_FOR_CODE[failure.code] : undefined;
      if (field) {
        form.setError(field, { message: describeError(failure).message });
      }
    },
  });

  useEffect(() => {
    if (isSignedOut) router.replace("/sign-in?next=/change-password");
  }, [isSignedOut, router]);

  if (!user) {
    return <FormSkeleton />;
  }
  const { errors } = form.formState;
  const showFormError =
    change.error instanceof Error &&
    !(change.error instanceof ApiError && FIELD_FOR_CODE[change.error.code]);

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => change.mutate(values))}
      className="flex flex-col gap-6"
    >
      {showFormError && <FormError error={describeError(change.error)} />}
      <FieldGroup>
        <Field data-invalid={Boolean(errors.currentPassword)}>
          <FieldLabel htmlFor="currentPassword">
            {user.mustChangePassword
              ? "Temporary password"
              : "Current password"}
          </FieldLabel>
          <PasswordInput
            id="currentPassword"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.currentPassword)}
            {...form.register("currentPassword")}
          />
          <FieldError errors={[errors.currentPassword]} />
        </Field>
        <Field data-invalid={Boolean(errors.newPassword)}>
          <FieldLabel htmlFor="newPassword">New password</FieldLabel>
          <PasswordInput
            id="newPassword"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.newPassword)}
            aria-describedby="newPassword-hint"
            {...form.register("newPassword")}
          />
          <FieldDescription id="newPassword-hint">
            At least {PASSWORD_MIN_LENGTH} characters. Avoid common passwords
            and your email address.
          </FieldDescription>
          <FieldError errors={[errors.newPassword]} />
        </Field>
        <Field data-invalid={Boolean(errors.confirmPassword)}>
          <FieldLabel htmlFor="confirmPassword">
            Confirm new password
          </FieldLabel>
          <PasswordInput
            id="confirmPassword"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirmPassword)}
            {...form.register("confirmPassword")}
          />
          <FieldError errors={[errors.confirmPassword]} />
        </Field>
      </FieldGroup>
      <SubmitButton isPending={change.isPending}>Set new password</SubmitButton>
    </form>
  );
}

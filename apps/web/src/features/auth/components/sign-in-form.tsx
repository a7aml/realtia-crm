"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRouter, useSearchParams } from "next/navigation";
import { useForm } from "react-hook-form";
import {
  Field,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { authApi } from "../api/auth-api";
import { describeError } from "../error-messages";
import { homePathFor } from "../home-path";
import { CURRENT_USER_KEY } from "../hooks/use-current-user";
import { type SignInValues, signInSchema } from "../schemas/auth-schemas";
import type { SignInScope } from "../types";
import { FormError } from "./form-error";
import { PasswordInput } from "./password-input";
import { SubmitButton } from "./submit-button";

interface SignInFormProps {
  scope: SignInScope;
}

export function SignInForm({ scope }: SignInFormProps) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const next = useSearchParams().get("next");
  const form = useForm<SignInValues>({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const signIn = useMutation({
    mutationFn: (values: SignInValues) => authApi.signIn(values, scope),
    onSuccess: (user) => {
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      router.replace(
        next
          ? safeRedirectPath(next, homePathFor(user.role))
          : homePathFor(user.role),
      );
    },
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => signIn.mutate(values))}
      className="flex flex-col gap-6"
    >
      {signIn.error && <FormError error={describeError(signIn.error)} />}
      <FieldGroup>
        <Field data-invalid={Boolean(errors.email)}>
          <FieldLabel htmlFor="email">Email</FieldLabel>
          <Input
            id="email"
            type="email"
            autoComplete="email"
            inputMode="email"
            aria-invalid={Boolean(errors.email)}
            {...form.register("email")}
          />
          <FieldError errors={[errors.email]} />
        </Field>
        <Field data-invalid={Boolean(errors.password)}>
          <FieldLabel htmlFor="password">Password</FieldLabel>
          <PasswordInput
            id="password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.password)}
            {...form.register("password")}
          />
          <FieldError errors={[errors.password]} />
        </Field>
      </FieldGroup>
      <SubmitButton isPending={signIn.isPending}>Sign in</SubmitButton>
    </form>
  );
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Camera, Laptop, LogOut, Trash2 } from "lucide-react";
import { useRef } from "react";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { EmptyState, SectionError } from "@/components/data-states";
import { StatusBadge } from "@/components/status-badge";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Field,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
} from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { authApi } from "@/features/auth/api/auth-api";
import { PasswordInput } from "@/features/auth/components/password-input";
import { describeError } from "@/features/auth/error-messages";
import { CURRENT_USER_KEY } from "@/features/auth/hooks/use-current-user";
import {
  type ChangePasswordValues,
  changePasswordSchema,
  PASSWORD_MIN_LENGTH,
} from "@/features/auth/schemas/auth-schemas";
import { ROLE_LABELS } from "@/features/auth/types";
import { ApiError } from "@/lib/api-error";
import { formatDate, formatLogTime, formatRate } from "@/lib/format";
import {
  useAccount,
  useRemoveAvatar,
  useRevokeOtherSessions,
  useRevokeSession,
  useSessions,
  useUpdateAccount,
  useUploadAvatar,
} from "../hooks/use-account";
import type { Account } from "../types";

/** account.md §2, checked early for a quick answer; the API checks again. */
const AVATAR_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_AVATAR_BYTES = 5 * 1024 * 1024;
const PHONE = /^\+?[0-9 ()-]{6,30}$/;

const errorMessage = (error: unknown) => describeError(error).message;

function Section({
  title,
  description,
  children,
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>{title}</h2>
        </CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent>{children}</CardContent>
    </Card>
  );
}

function AvatarEditor({ account }: { account: Account }) {
  const input = useRef<HTMLInputElement>(null);
  const upload = useUploadAvatar();
  const remove = useRemoveAvatar();
  const busy = upload.isPending || remove.isPending;
  const initials =
    `${account.firstName.charAt(0)}${account.lastName.charAt(0)}`.toUpperCase();

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      toast.error("Choose a JPG, PNG or WebP photo.");
    } else if (file.size > MAX_AVATAR_BYTES) {
      toast.error("Photos can be at most 5 MB.");
    } else {
      upload.mutate(file, {
        onSuccess: () => toast.success("Photo updated"),
        onError: (error) =>
          toast.error(
            error instanceof ApiError ? errorMessage(error) : error.message,
          ),
      });
    }
  };

  return (
    <div className="flex flex-wrap items-center gap-4">
      <Avatar className="size-20">
        {account.avatarUrl && (
          <AvatarImage src={account.avatarUrl} alt="Your photo" />
        )}
        <AvatarFallback className="bg-primary-soft text-xl font-medium text-primary">
          {initials}
        </AvatarFallback>
      </Avatar>
      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            disabled={busy}
            onClick={() => input.current?.click()}
          >
            <Camera aria-hidden="true" />
            {upload.isPending
              ? "Uploading…"
              : account.avatarUrl
                ? "Change photo"
                : "Upload photo"}
          </Button>
          {account.avatarUrl && (
            <Button
              variant="ghost"
              disabled={busy}
              onClick={() =>
                remove.mutate(undefined, {
                  onSuccess: () => toast.success("Photo removed"),
                  onError: (error) => toast.error(errorMessage(error)),
                })
              }
            >
              <Trash2 aria-hidden="true" />
              Remove
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">
          JPG, PNG or WebP, up to 5 MB.
        </p>
      </div>
      <input
        ref={input}
        type="file"
        accept={AVATAR_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-hidden="true"
        onChange={(event) => {
          onFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
    </div>
  );
}

const profileSchema = (phoneRequired: boolean) =>
  z.object({
    firstName: z
      .string()
      .trim()
      .min(1, "Enter your first name.")
      .max(100, "Use at most 100 characters."),
    lastName: z
      .string()
      .trim()
      .min(1, "Enter your last name.")
      .max(100, "Use at most 100 characters."),
    phone: z
      .string()
      .trim()
      .refine(
        (value) => value !== "" || !phoneRequired,
        "Enter your phone number.",
      )
      .refine(
        (value) => value === "" || PHONE.test(value),
        "Enter a valid phone number.",
      ),
  });

type ProfileValues = z.infer<ReturnType<typeof profileSchema>>;

function ProfileForm({ account }: { account: Account }) {
  const isAgent = account.role === "AGENT";
  const update = useUpdateAccount();
  const form = useForm<ProfileValues>({
    resolver: zodResolver(profileSchema(isAgent)),
    values: {
      firstName: account.firstName,
      lastName: account.lastName,
      phone: account.phone ?? "",
    },
  });
  const { errors, isDirty } = form.formState;
  const onSubmit = (values: ProfileValues) =>
    update.mutate(
      {
        firstName: values.firstName,
        lastName: values.lastName,
        phone: values.phone === "" ? null : values.phone,
      },
      {
        onSuccess: () => toast.success("Profile saved"),
        onError: (error) => {
          if (
            error instanceof ApiError &&
            error.code === "ACCOUNT_PHONE_REQUIRED"
          ) {
            form.setError("phone", { message: "Enter your phone number." });
          } else {
            toast.error(errorMessage(error));
          }
        },
      },
    );

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-6"
    >
      <FieldGroup className="grid gap-4 sm:grid-cols-2">
        <Field data-invalid={Boolean(errors.firstName)}>
          <FieldLabel htmlFor="account-first-name">First name</FieldLabel>
          <Input
            id="account-first-name"
            autoComplete="given-name"
            aria-invalid={Boolean(errors.firstName)}
            {...form.register("firstName")}
          />
          <FieldError errors={[errors.firstName]} />
        </Field>
        <Field data-invalid={Boolean(errors.lastName)}>
          <FieldLabel htmlFor="account-last-name">Last name</FieldLabel>
          <Input
            id="account-last-name"
            autoComplete="family-name"
            aria-invalid={Boolean(errors.lastName)}
            {...form.register("lastName")}
          />
          <FieldError errors={[errors.lastName]} />
        </Field>
        <Field data-invalid={Boolean(errors.phone)}>
          <FieldLabel htmlFor="account-phone">Phone</FieldLabel>
          <Input
            id="account-phone"
            type="tel"
            autoComplete="tel"
            aria-invalid={Boolean(errors.phone)}
            {...form.register("phone")}
          />
          {!isAgent && <FieldDescription>Optional.</FieldDescription>}
          <FieldError errors={[errors.phone]} />
        </Field>
        <Field>
          <FieldLabel htmlFor="account-email">Email</FieldLabel>
          <Input id="account-email" value={account.email} readOnly disabled />
          <FieldDescription>
            {isAgent
              ? "Ask an admin to change your email."
              : "Your email can't be changed yet."}
          </FieldDescription>
        </Field>
      </FieldGroup>
      <div>
        <Button type="submit" disabled={!isDirty || update.isPending}>
          {update.isPending ? "Saving…" : "Save changes"}
        </Button>
      </div>
    </form>
  );
}

function Detail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="text-sm font-medium">{value}</dd>
    </div>
  );
}

function AccountDetails({ account }: { account: Account }) {
  const rate = (value: string | null) =>
    value ? formatRate(value) : "Agency default";
  return (
    <dl className="grid gap-4 sm:grid-cols-3">
      <Detail label="Role" value={ROLE_LABELS[account.role]} />
      <Detail label="Member since" value={formatDate(account.createdAt)} />
      <Detail
        label="Last sign-in"
        value={account.lastLoginAt ? formatLogTime(account.lastLoginAt) : "—"}
      />
      {account.agent && (
        <>
          <Detail
            label="License number"
            value={account.agent.licenseNumber ?? "—"}
          />
          <Detail
            label="Sale commission"
            value={rate(account.agent.saleCommissionRate)}
          />
          <Detail
            label="Rental commission"
            value={rate(account.agent.rentalCommissionRate)}
          />
        </>
      )}
    </dl>
  );
}

const PASSWORD_FIELD: Record<string, keyof ChangePasswordValues> = {
  AUTH_CURRENT_PASSWORD_INVALID: "currentPassword",
  AUTH_PASSWORD_UNCHANGED: "newPassword",
  AUTH_WEAK_PASSWORD: "newPassword",
};

function PasswordForm() {
  const queryClient = useQueryClient();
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
    onSuccess: (user) => {
      queryClient.setQueryData(CURRENT_USER_KEY, user);
      void queryClient.invalidateQueries({ queryKey: ["account", "sessions"] });
      form.reset();
      toast.success("Password changed", {
        description: "You were signed out on your other devices.",
      });
    },
    onError: (error) => {
      const field =
        error instanceof ApiError ? PASSWORD_FIELD[error.code] : undefined;
      if (field) form.setError(field, { message: errorMessage(error) });
      else toast.error(errorMessage(error));
    },
  });
  const { errors } = form.formState;

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit((values) => change.mutate(values))}
      className="flex max-w-md flex-col gap-6"
    >
      <FieldGroup>
        <Field data-invalid={Boolean(errors.currentPassword)}>
          <FieldLabel htmlFor="account-current-password">
            Current password
          </FieldLabel>
          <PasswordInput
            id="account-current-password"
            autoComplete="current-password"
            aria-invalid={Boolean(errors.currentPassword)}
            {...form.register("currentPassword")}
          />
          <FieldError errors={[errors.currentPassword]} />
        </Field>
        <Field data-invalid={Boolean(errors.newPassword)}>
          <FieldLabel htmlFor="account-new-password">New password</FieldLabel>
          <PasswordInput
            id="account-new-password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.newPassword)}
            {...form.register("newPassword")}
          />
          <FieldDescription>
            At least {PASSWORD_MIN_LENGTH} characters. Avoid common passwords
            and your email address.
          </FieldDescription>
          <FieldError errors={[errors.newPassword]} />
        </Field>
        <Field data-invalid={Boolean(errors.confirmPassword)}>
          <FieldLabel htmlFor="account-confirm-password">
            Confirm new password
          </FieldLabel>
          <PasswordInput
            id="account-confirm-password"
            autoComplete="new-password"
            aria-invalid={Boolean(errors.confirmPassword)}
            {...form.register("confirmPassword")}
          />
          <FieldError errors={[errors.confirmPassword]} />
        </Field>
      </FieldGroup>
      <div>
        <Button type="submit" disabled={change.isPending}>
          {change.isPending ? "Changing…" : "Change password"}
        </Button>
      </div>
    </form>
  );
}

function SessionsList() {
  const sessions = useSessions();
  const revoke = useRevokeSession();
  const revokeOthers = useRevokeOtherSessions();

  if (sessions.error && !sessions.data) {
    return (
      <SectionError
        error={sessions.error}
        onRetry={() => void sessions.refetch()}
      />
    );
  }
  if (!sessions.data) {
    return <Skeleton className="h-32 w-full" aria-label="Loading sessions" />;
  }
  if (sessions.data.length === 0) {
    return <EmptyState icon={Laptop} title="No active sessions" />;
  }
  const others = sessions.data.filter((session) => !session.current);
  return (
    <div className="flex flex-col gap-4">
      <ul className="divide-y rounded-lg border">
        {sessions.data.map((session) => (
          <li
            key={session.id}
            className="flex flex-wrap items-center justify-between gap-3 p-4"
          >
            <div className="flex items-start gap-3">
              <Laptop
                className="mt-0.5 size-5 text-muted-foreground"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                  {session.device}
                  {session.current && (
                    <StatusBadge tone="success">This device</StatusBadge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">
                  {session.ipAddress ?? "Unknown IP"} · Signed in{" "}
                  {formatLogTime(session.signedInAt)} · Last active{" "}
                  {formatLogTime(session.lastUsedAt)}
                </p>
              </div>
            </div>
            {!session.current && (
              <Button
                variant="outline"
                disabled={revoke.isPending}
                aria-label={`Sign out ${session.device}`}
                onClick={() =>
                  revoke.mutate(session.id, {
                    onSuccess: () => toast.success("Session signed out"),
                    onError: (error) => toast.error(errorMessage(error)),
                  })
                }
              >
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
      {others.length > 0 && (
        <div>
          <Button
            variant="outline"
            disabled={revokeOthers.isPending}
            onClick={() =>
              revokeOthers.mutate(undefined, {
                onSuccess: () =>
                  toast.success("Signed out of all other sessions"),
                onError: (error) => toast.error(errorMessage(error)),
              })
            }
          >
            <LogOut aria-hidden="true" />
            Sign out of all other sessions
          </Button>
        </div>
      )}
    </div>
  );
}

/**
 * "Your account" (docs/business/account.md), also for clients and owners
 * on /account (client-portal.md §2).
 */
export function AccountPage() {
  const account = useAccount();

  let profile: React.ReactNode;
  if (account.error && !account.data) {
    profile = (
      <SectionError
        error={account.error}
        onRetry={() => void account.refetch()}
      />
    );
  } else if (!account.data) {
    profile = <Skeleton className="h-64 w-full" aria-label="Loading profile" />;
  } else {
    profile = (
      <div className="flex flex-col gap-8">
        {/* Avatars are for staff (client-portal.md §2). */}
        {(account.data.role === "AGENT" || account.data.role === "ADMIN") && (
          <AvatarEditor account={account.data} />
        )}
        <ProfileForm account={account.data} />
        <AccountDetails account={account.data} />
      </div>
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Your account</h1>
        <p className="text-sm text-muted-foreground">
          Your profile, password and signed-in devices.
        </p>
      </div>
      <Section title="Profile">{profile}</Section>
      {/* Held back while the profile loads, so it doesn't push them down. */}
      {(account.data || account.error) && (
        <>
          <Section
            title="Password"
            description="Changing it signs you out on your other devices."
          >
            <PasswordForm />
          </Section>
          <Section
            title="Sessions"
            description="Devices signed in to your account."
          >
            <SessionsList />
          </Section>
        </>
      )}
    </div>
  );
}

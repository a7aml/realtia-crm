"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { CircleAlert, RotateCw } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "@/lib/toast";
import { z } from "zod";
import { SectionError } from "@/components/data-states";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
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
import { describeError } from "@/features/auth/error-messages";
import { ApiError } from "@/lib/api-error";
import { formatLogTime } from "@/lib/format";
import { useSettings, useUpdateSettings } from "../hooks/use-settings";
import type { Settings } from "../types";

/** Same rules as the API (agency-settings.md §2). */
const rate = z
  .number({ error: "Enter a percent." })
  .min(0, "Use 0 to 100.")
  .max(100, "Use 0 to 100.")
  .refine(
    // Floating point: 2.55 * 100 is 254.99999…, so compare with a tolerance.
    (value) => Math.abs(Math.round(value * 100) - value * 100) < 1e-6,
    "Use at most 2 decimals.",
  );

const schema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Use at least 2 characters.")
    .max(100, "Use at most 100 characters."),
  branchName: z.string().trim().max(100, "Use at most 100 characters."),
  defaultSaleCommissionRate: rate,
  defaultRentalCommissionRate: rate,
  stuckDealDays: z
    .number({ error: "Enter a number of days." })
    .int("Use whole days.")
    .min(1, "Use 1 to 90 days.")
    .max(90, "Use 1 to 90 days."),
});

type Values = z.infer<typeof schema>;

const valuesOf = (settings: Settings): Values => ({
  name: settings.name,
  branchName: settings.branchName ?? "",
  defaultSaleCommissionRate: Number(settings.defaultSaleCommissionRate),
  defaultRentalCommissionRate: Number(settings.defaultRentalCommissionRate),
  stuckDealDays: settings.stuckDealDays,
});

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

function SettingsForm({
  settings,
  onReload,
}: {
  settings: Settings;
  onReload: () => void;
}) {
  const update = useUpdateSettings();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    values: valuesOf(settings),
  });
  const { errors, isDirty } = form.formState;
  const stale =
    update.error instanceof ApiError && update.error.code === "SETTINGS_STALE";

  const onSubmit = (values: Values) =>
    update.mutate(
      {
        version: settings.version,
        name: values.name,
        branchName: values.branchName === "" ? null : values.branchName,
        defaultSaleCommissionRate: values.defaultSaleCommissionRate,
        defaultRentalCommissionRate: values.defaultRentalCommissionRate,
        stuckDealDays: values.stuckDealDays,
      },
      {
        onSuccess: () => toast.success("Settings saved"),
        onError: (error) => {
          if (!(error instanceof ApiError && error.code === "SETTINGS_STALE")) {
            toast.error(describeError(error).message);
          }
        },
      },
    );

  const number = (field: keyof Values) =>
    form.register(field, { valueAsNumber: true });

  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(onSubmit)}
      className="flex flex-col gap-6"
    >
      {stale && (
        <Alert variant="destructive">
          <CircleAlert aria-hidden="true" />
          <AlertTitle>Someone else saved first</AlertTitle>
          <AlertDescription className="flex flex-col items-start gap-3">
            Another admin changed the settings while you were editing. Reload to
            see their changes, then make yours again.
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                update.reset();
                onReload();
              }}
            >
              <RotateCw aria-hidden="true" />
              Reload settings
            </Button>
          </AlertDescription>
        </Alert>
      )}

      <Section title="Agency" description="Shown in the top bar for everyone.">
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={Boolean(errors.name)}>
            <FieldLabel htmlFor="settings-name">Agency name</FieldLabel>
            <Input
              id="settings-name"
              aria-invalid={Boolean(errors.name)}
              {...form.register("name")}
            />
            <FieldError errors={[errors.name]} />
          </Field>
          <Field data-invalid={Boolean(errors.branchName)}>
            <FieldLabel htmlFor="settings-branch">Branch name</FieldLabel>
            <Input
              id="settings-branch"
              aria-invalid={Boolean(errors.branchName)}
              {...form.register("branchName")}
            />
            <FieldDescription>Optional.</FieldDescription>
            <FieldError errors={[errors.branchName]} />
          </Field>
        </FieldGroup>
      </Section>

      <Section
        title="Commission defaults"
        description="Used when an agent has no rate of their own. A change applies only to commissions created after it; existing commissions keep their rate."
      >
        <FieldGroup className="grid gap-4 sm:grid-cols-2">
          <Field data-invalid={Boolean(errors.defaultSaleCommissionRate)}>
            <FieldLabel htmlFor="settings-sale-rate">Sale rate (%)</FieldLabel>
            <Input
              id="settings-sale-rate"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              max={100}
              aria-invalid={Boolean(errors.defaultSaleCommissionRate)}
              {...number("defaultSaleCommissionRate")}
            />
            <FieldDescription>
              Percent of the final sale price.
            </FieldDescription>
            <FieldError errors={[errors.defaultSaleCommissionRate]} />
          </Field>
          <Field data-invalid={Boolean(errors.defaultRentalCommissionRate)}>
            <FieldLabel htmlFor="settings-rental-rate">
              Rental rate (%)
            </FieldLabel>
            <Input
              id="settings-rental-rate"
              type="number"
              inputMode="decimal"
              step="0.01"
              min={0}
              max={100}
              aria-invalid={Boolean(errors.defaultRentalCommissionRate)}
              {...number("defaultRentalCommissionRate")}
            />
            <FieldDescription>
              Percent of the monthly rent (100 = one month&apos;s rent).
            </FieldDescription>
            <FieldError errors={[errors.defaultRentalCommissionRate]} />
          </Field>
        </FieldGroup>
      </Section>

      <Section title="Pipeline">
        <Field
          data-invalid={Boolean(errors.stuckDealDays)}
          className="max-w-xs"
        >
          <FieldLabel htmlFor="settings-stuck">
            Stuck deal threshold (days)
          </FieldLabel>
          <Input
            id="settings-stuck"
            type="number"
            inputMode="numeric"
            step="1"
            min={1}
            max={90}
            aria-invalid={Boolean(errors.stuckDealDays)}
            {...number("stuckDealDays")}
          />
          <FieldDescription>
            Open deals with no stage change for this long show as stuck in the
            pipeline report. Applies at once.
          </FieldDescription>
          <FieldError errors={[errors.stuckDealDays]} />
        </Field>
      </Section>

      <Section
        title="Region"
        description="Set when the system is installed. Changing them would change the meaning of every stored amount and date."
      >
        <dl className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">Currency</dt>
            <dd className="text-sm font-medium">{settings.currency}</dd>
          </div>
          <div className="flex flex-col gap-1">
            <dt className="text-sm text-muted-foreground">Time zone</dt>
            <dd className="text-sm font-medium">{settings.timeZone}</dd>
          </div>
        </dl>
      </Section>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={!isDirty || update.isPending}>
          {update.isPending ? "Saving…" : "Save settings"}
        </Button>
        <p className="text-sm text-muted-foreground">
          Last changed {formatLogTime(settings.updatedAt)}
          {settings.updatedByName ? ` by ${settings.updatedByName}` : ""}.
        </p>
      </div>
    </form>
  );
}

/** Agency settings for admins (docs/business/agency-settings.md). */
export function SettingsPage() {
  const settings = useSettings();

  let body: React.ReactNode;
  if (settings.error && !settings.data) {
    body = (
      <SectionError
        error={settings.error}
        onRetry={() => void settings.refetch()}
      />
    );
  } else if (!settings.data) {
    body = <Skeleton className="h-96 w-full" aria-label="Loading settings" />;
  } else {
    body = (
      <SettingsForm
        settings={settings.data}
        onReload={() => void settings.refetch()}
      />
    );
  }

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-6">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Settings</h1>
        <p className="text-sm text-muted-foreground">
          Agency-wide settings. Every change is recorded in the audit log.
        </p>
      </div>
      {body}
    </div>
  );
}

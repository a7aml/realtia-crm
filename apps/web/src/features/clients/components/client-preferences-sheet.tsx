"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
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
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import {
  PROPERTY_TYPE_LABELS,
  type ListingType,
  type PropertyType,
} from "@/features/properties/types";
import { describeClientError, fieldErrors } from "../error-messages";
import { useSavePreferences } from "../hooks/use-clients";
import {
  type PreferencesFormValues,
  preferencesFormSchema,
} from "../schemas/client-schema";
import type { ClientPreferences } from "../types";

const LISTING_ITEMS = [
  { value: "ANY", label: "Buy or rent" },
  { value: "SALE", label: "Buy" },
  { value: "RENT", label: "Rent" },
];

const text = (value: string | number | null) =>
  value === null ? "" : String(Number(value));

function toValues(
  preferences: ClientPreferences | null,
): PreferencesFormValues {
  return {
    listingType: preferences?.listingType ?? "ANY",
    minBudget: text(preferences?.minBudget ?? null),
    maxBudget: text(preferences?.maxBudget ?? null),
    propertyTypes: preferences?.propertyTypes ?? [],
    areas: preferences?.areas.join(", ") ?? "",
    minBedrooms: text(preferences?.minBedrooms ?? null),
    maxBedrooms: text(preferences?.maxBedrooms ?? null),
    minBathrooms: text(preferences?.minBathrooms ?? null),
    minSizeSqm: text(preferences?.minSizeSqm ?? null),
    maxSizeSqm: text(preferences?.maxSizeSqm ?? null),
    mustHaves: preferences?.mustHaves.join(", ") ?? "",
    moveInDate: preferences?.moveInDate ?? "",
  };
}

const list = (value: string) =>
  value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
const orNull = (value: string) => value || null;
const numberOrNull = (value: string) => (value ? Number(value) : null);

function toInput(values: PreferencesFormValues): Partial<ClientPreferences> {
  return {
    listingType:
      values.listingType === "ANY" ? null : (values.listingType as ListingType),
    minBudget: orNull(values.minBudget),
    maxBudget: orNull(values.maxBudget),
    currency: "SGD",
    propertyTypes: values.propertyTypes as PropertyType[],
    areas: list(values.areas),
    minBedrooms: numberOrNull(values.minBedrooms),
    maxBedrooms: numberOrNull(values.maxBedrooms),
    minBathrooms: numberOrNull(values.minBathrooms),
    minSizeSqm: orNull(values.minSizeSqm),
    maxSizeSqm: orNull(values.maxSizeSqm),
    mustHaves: list(values.mustHaves),
    moveInDate: orNull(values.moveInDate),
  };
}

type TextName = Exclude<
  keyof PreferencesFormValues,
  "listingType" | "propertyTypes"
>;

/**
 * Edits the client's whole preference set (clients.md §5). The client
 * edits their own in the portal (client-portal.md §2) with `saveWith`.
 */
export function ClientPreferencesSheet({
  clientId,
  preferences,
  open,
  onOpenChange,
  saveWith,
  forClient = false,
}: {
  clientId: string;
  preferences: ClientPreferences | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Saves elsewhere than the agent's client endpoint (the portal). */
  saveWith?: (input: Partial<ClientPreferences>) => Promise<unknown>;
  /** Wording for the client themselves. */
  forClient?: boolean;
}) {
  const queryClient = useQueryClient();
  const agentSave = useSavePreferences(clientId);
  const portalSave = useMutation({
    mutationFn: (input: Partial<ClientPreferences>) =>
      saveWith ? saveWith(input) : Promise.resolve(undefined),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["portal"] }),
  });
  const save = saveWith ? portalSave : agentSave;
  const form = useForm<PreferencesFormValues>({
    resolver: zodResolver(preferencesFormSchema),
    defaultValues: toValues(preferences),
  });
  const apiErrors = fieldErrors(save.error);

  useEffect(() => {
    if (open) {
      form.reset(toValues(preferences));
      save.reset();
    }
    // Reset only when the sheet opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const field = (
    name: TextName,
    label: string,
    options: {
      inputMode?: "numeric" | "decimal";
      type?: string;
      hint?: string;
    } = {},
  ) => {
    const message = form.formState.errors[name]?.message ?? apiErrors[name];
    return (
      <Field data-invalid={Boolean(message)}>
        <FieldLabel htmlFor={`pref-${name}`}>{label}</FieldLabel>
        <Input
          id={`pref-${name}`}
          autoComplete="off"
          inputMode={options.inputMode}
          type={options.type}
          aria-invalid={Boolean(message)}
          {...form.register(name)}
        />
        {options.hint && <FieldDescription>{options.hint}</FieldDescription>}
        <FieldError errors={[message ? { message } : undefined]} />
      </Field>
    );
  };

  const submit = form.handleSubmit((values) =>
    save.mutate(toInput(values), {
      onSuccess: () => {
        toast.success("Preferences saved");
        onOpenChange(false);
      },
    }),
  );

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>Preferences</SheetTitle>
          <SheetDescription>
            {forClient
              ? "What you are looking for. Leave a field empty if it does not matter."
              : "What the client is looking for. Leave a field empty if it does not matter."}
          </SheetDescription>
        </SheetHeader>
        <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
          {save.error && Object.keys(apiErrors).length === 0 && (
            <FormError error={describeClientError(save.error)} />
          )}
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="pref-listingType">Wants to</FieldLabel>
              <Controller
                control={form.control}
                name="listingType"
                render={({ field: control }) => (
                  <Select
                    items={LISTING_ITEMS}
                    value={control.value}
                    onValueChange={(next) => control.onChange(String(next))}
                  >
                    <SelectTrigger id="pref-listingType" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {LISTING_ITEMS.map((item) => (
                        <SelectItem key={item.value} value={item.value}>
                          {item.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("minBudget", "Budget from (S$)", { inputMode: "decimal" })}
              {field("maxBudget", "Budget up to (S$)", {
                inputMode: "decimal",
              })}
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">
                Property types
              </legend>
              <Controller
                control={form.control}
                name="propertyTypes"
                render={({ field: control }) => (
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(PROPERTY_TYPE_LABELS).map(
                      ([value, label]) => (
                        <label
                          key={value}
                          className="flex items-center gap-2 text-sm"
                        >
                          <Checkbox
                            checked={control.value.includes(value)}
                            onCheckedChange={(checked) =>
                              control.onChange(
                                checked
                                  ? [...control.value, value]
                                  : control.value.filter(
                                      (item) => item !== value,
                                    ),
                              )
                            }
                          />
                          {label}
                        </label>
                      ),
                    )}
                  </div>
                )}
              />
            </fieldset>
            {field("areas", "Areas", {
              hint: "Separate with commas, e.g. Orchard, Novena.",
            })}
            <div className="grid gap-4 sm:grid-cols-3">
              {field("minBedrooms", "Bedrooms from", { inputMode: "numeric" })}
              {field("maxBedrooms", "Bedrooms up to", { inputMode: "numeric" })}
              {field("minBathrooms", "Bathrooms from", {
                inputMode: "numeric",
              })}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              {field("minSizeSqm", "Size from (m²)", { inputMode: "decimal" })}
              {field("maxSizeSqm", "Size up to (m²)", { inputMode: "decimal" })}
            </div>
            {field("mustHaves", "Must haves", {
              hint: "Separate with commas, e.g. Near MRT, Pet friendly.",
            })}
            {field("moveInDate", "Move-in date", { type: "date" })}
          </FieldGroup>
          <SheetFooter className="flex-row justify-end px-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <SubmitButton isPending={save.isPending}>
              Save preferences
            </SubmitButton>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}

"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useRouter } from "next/navigation";
import { Controller, useForm, useWatch } from "react-hook-form";
import { toast } from "@/lib/toast";
import { z } from "zod";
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
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { formatMoney } from "@/lib/format";
import { describeDealError, fieldErrors } from "../error-messages";
import { useDealOptions } from "../hooks/use-deal-options";
import { useCreateDeal, useUpdateDeal } from "../hooks/use-deals";
import { DEALS_BASE_PATH, type DealDetail, type DealInput } from "../types";

// Same limits as the API (12 digits, 2 decimals, above zero).
const AMOUNT = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;
const amount = z
  .string()
  .trim()
  .refine(
    (value) => value === "" || AMOUNT.test(value.replace(/,/g, "")),
    "Enter an amount above 0, e.g. 1250000.",
  );

const createSchema = z.object({
  clientId: z.string().min(1, "Choose the client."),
  propertyId: z.string().min(1, "Choose the listing."),
  expectedValue: amount,
});
type CreateValues = z.infer<typeof createSchema>;

function Choice({
  id,
  label,
  items,
  value,
  onChange,
  error,
}: {
  id: string;
  label: string;
  items: { value: string; label: string }[];
  value: string;
  onChange: (value: string) => void;
  error?: string;
}) {
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={id}>{label}</FieldLabel>
      <Select
        items={items}
        value={value || null}
        onValueChange={(next) => onChange(String(next))}
      >
        <SelectTrigger id={id} className="w-full" aria-invalid={Boolean(error)}>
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
      <FieldError errors={[error ? { message: error } : undefined]} />
    </Field>
  );
}

/** Mounted only while open, so every opening starts with an empty form. */
function CreateDealForm({
  defaults,
  onDone,
}: {
  defaults: Partial<Pick<CreateValues, "clientId" | "propertyId">>;
  onDone: () => void;
}) {
  const router = useRouter();
  const options = useDealOptions();
  const create = useCreateDeal();
  const form = useForm<CreateValues>({
    resolver: zodResolver(createSchema),
    defaultValues: {
      clientId: defaults.clientId ?? "",
      propertyId: defaults.propertyId ?? "",
      expectedValue: "",
    },
  });
  const { errors } = form.formState;
  const apiErrors = fieldErrors(create.error);
  const propertyId = useWatch({ control: form.control, name: "propertyId" });
  const listing = options.openListings.find(
    (item) => item.value === propertyId,
  );

  const submit = form.handleSubmit((values) => {
    if (!listing) return;
    // The deal type follows the listing (deals.md §2: they must match).
    const input: DealInput = {
      clientId: values.clientId,
      propertyId: values.propertyId,
      dealType: listing.listingType,
      ...(values.expectedValue
        ? { expectedValue: values.expectedValue.replace(/,/g, "") }
        : {}),
    };
    create.mutate(input, {
      onSuccess: (deal) => {
        toast.success("Deal created");
        onDone();
        router.push(`${DEALS_BASE_PATH.agent}/${deal.id}`);
      },
    });
  });

  const fieldError = (name: keyof CreateValues) =>
    errors[name]?.message ?? apiErrors[name];
  const showFormError =
    create.error &&
    Object.keys(apiErrors).every((field) => !(field in form.getValues()));

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
      {showFormError && <FormError error={describeDealError(create.error)} />}
      <FieldGroup>
        <Controller
          control={form.control}
          name="clientId"
          render={({ field }) => (
            <Choice
              id="clientId"
              label="Client"
              items={options.eligibleClients}
              value={field.value}
              onChange={field.onChange}
              error={fieldError("clientId")}
            />
          )}
        />
        <Controller
          control={form.control}
          name="propertyId"
          render={({ field }) => (
            <Choice
              id="propertyId"
              label="Listing"
              items={options.openListings}
              value={field.value}
              onChange={field.onChange}
              error={fieldError("propertyId")}
            />
          )}
        />
        <Field data-invalid={Boolean(fieldError("expectedValue"))}>
          <FieldLabel htmlFor="expectedValue">
            Expected value (optional)
          </FieldLabel>
          <Input
            id="expectedValue"
            inputMode="decimal"
            placeholder={
              listing ? String(Number(listing.price.amount)) : "1250000"
            }
            aria-invalid={Boolean(fieldError("expectedValue"))}
            {...form.register("expectedValue")}
          />
          <FieldDescription>
            {listing
              ? `Leave empty to use the listing price, ${formatMoney(
                  listing.price,
                )}${listing.listingType === "RENT" ? " a month" : ""}.`
              : "Leave empty to use the listing price."}
          </FieldDescription>
          <FieldError
            errors={[
              fieldError("expectedValue")
                ? { message: fieldError("expectedValue") }
                : undefined,
            ]}
          />
        </Field>
      </FieldGroup>
      <SheetFooter className="flex-row justify-end px-0">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton isPending={create.isPending}>Create deal</SubmitButton>
      </SheetFooter>
    </form>
  );
}

export function DealFormSheet({
  open,
  onOpenChange,
  defaults = {},
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaults?: Partial<Pick<CreateValues, "clientId" | "propertyId">>;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>New deal</SheetTitle>
          <SheetDescription>
            For one of your clients, on your listing or another agent&apos;s
            open listing. The deal type follows the listing.
          </SheetDescription>
        </SheetHeader>
        {open && (
          <CreateDealForm
            defaults={defaults}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

const valueSchema = z.object({
  expectedValue: amount.refine((value) => value !== "", "Enter the value."),
});
type ValueValues = z.infer<typeof valueSchema>;

function EditValueForm({
  deal,
  onDone,
}: {
  deal: DealDetail;
  onDone: () => void;
}) {
  const update = useUpdateDeal(deal);
  const form = useForm<ValueValues>({
    resolver: zodResolver(valueSchema),
    defaultValues: {
      expectedValue: deal.expectedValue
        ? String(Number(deal.expectedValue.amount))
        : "",
    },
  });
  const error =
    form.formState.errors.expectedValue?.message ??
    fieldErrors(update.error).expectedValue;
  const submit = form.handleSubmit((values) =>
    update.mutate(values.expectedValue.replace(/,/g, ""), {
      onSuccess: () => {
        toast.success("Expected value saved");
        onDone();
      },
    }),
  );
  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
      {update.error && !error && (
        <FormError error={describeDealError(update.error)} />
      )}
      <Field data-invalid={Boolean(error)}>
        <FieldLabel htmlFor="dealValue">
          Expected value ({deal.value?.currency ?? "SGD"})
        </FieldLabel>
        <Input
          id="dealValue"
          inputMode="decimal"
          aria-invalid={Boolean(error)}
          {...form.register("expectedValue")}
        />
        <FieldError errors={[error ? { message: error } : undefined]} />
      </Field>
      <SheetFooter className="flex-row justify-end px-0">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton isPending={update.isPending}>Save value</SubmitButton>
      </SheetFooter>
    </form>
  );
}

/** Decision: only the expected value of an open deal is edited. */
export function DealValueSheet({
  deal,
  open,
  onOpenChange,
}: {
  deal: DealDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>Edit expected value</SheetTitle>
          <SheetDescription>{deal.property.title}</SheetDescription>
        </SheetHeader>
        {open && (
          <EditValueForm deal={deal} onDone={() => onOpenChange(false)} />
        )}
      </SheetContent>
    </Sheet>
  );
}

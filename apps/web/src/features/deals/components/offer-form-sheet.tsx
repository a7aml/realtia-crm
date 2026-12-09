"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm } from "react-hook-form";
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
import { Textarea } from "@/components/ui/textarea";
import { FormError } from "@/features/auth/components/form-error";
import { SubmitButton } from "@/features/auth/components/submit-button";
import { formatMoney } from "@/lib/format";
import { type CounterInput, dealsApi } from "../api/deals-api";
import { describeDealError, fieldErrors } from "../error-messages";
import { useDealWrite } from "../hooks/use-deals";
import type { DealDetail, DealOffer } from "../types";

// Same limits as the API (12 digits, 2 decimals, above zero).
const AMOUNT = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;
const PARTIES = [
  { value: "CLIENT", label: "The client (buyer or tenant)" },
  { value: "OWNER", label: "The owner" },
];

const schema = z
  .object({
    madeBy: z.enum(["CLIENT", "OWNER"]),
    amount: z
      .string()
      .trim()
      .refine(
        (value) => AMOUNT.test(value.replace(/,/g, "")),
        "Enter an amount above 0, e.g. 950000.",
      ),
    conditions: z.string().trim().max(2000, "Use at most 2000 characters."),
    expiryDate: z.string(),
    expiryTime: z.string(),
  })
  .superRefine((values, context) => {
    if (!values.expiryDate) return;
    const at = new Date(`${values.expiryDate}T${values.expiryTime || "23:59"}`);
    if (at.getTime() <= Date.now()) {
      context.addIssue({
        code: "custom",
        path: ["expiryDate"],
        message: "Choose an expiry in the future.",
      });
    }
  });
type Values = z.infer<typeof schema>;

function toInput(values: Values): CounterInput {
  return {
    amount: values.amount.replace(/,/g, ""),
    ...(values.conditions ? { conditions: values.conditions } : {}),
    ...(values.expiryDate
      ? {
          expiresAt: new Date(
            `${values.expiryDate}T${values.expiryTime || "23:59"}`,
          ).toISOString(),
        }
      : {}),
  };
}

const OTHER: Record<DealOffer["madeBy"], DealOffer["madeBy"]> = {
  CLIENT: "OWNER",
  OWNER: "CLIENT",
};

function OfferForm({
  deal,
  counterTo,
  onDone,
}: {
  deal: DealDetail;
  counterTo?: DealOffer;
  onDone: () => void;
}) {
  const record = useDealWrite((values: Values) =>
    counterTo
      ? dealsApi.counterOffer(deal.id, counterTo.id, toInput(values))
      : dealsApi.recordOffer(deal.id, {
          madeBy: values.madeBy,
          ...toInput(values),
        }),
  );
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      madeBy: counterTo ? OTHER[counterTo.madeBy] : "CLIENT",
      amount: "",
      conditions: "",
      expiryDate: "",
      expiryTime: "",
    },
  });
  const { errors } = form.formState;
  const api = fieldErrors(record.error);
  const amountError = errors.amount?.message ?? api.amount;
  const expiryError = errors.expiryDate?.message ?? api.expiresAt;
  const submit = form.handleSubmit((values) =>
    record.mutate(values, {
      onSuccess: () => {
        toast.success(counterTo ? "Counter-offer recorded" : "Offer recorded");
        onDone();
      },
    }),
  );
  const currency = deal.value?.currency ?? "SGD";

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
      {record.error && !amountError && !expiryError && (
        <FormError error={describeDealError(record.error)} />
      )}
      <FieldGroup>
        {!counterTo && (
          <Controller
            control={form.control}
            name="madeBy"
            render={({ field }) => (
              <Field>
                <FieldLabel htmlFor="madeBy">Made by</FieldLabel>
                <Select
                  items={PARTIES}
                  value={field.value}
                  onValueChange={(value) => field.onChange(String(value))}
                >
                  <SelectTrigger id="madeBy" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PARTIES.map((party) => (
                      <SelectItem key={party.value} value={party.value}>
                        {party.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            )}
          />
        )}
        <Field data-invalid={Boolean(amountError)}>
          <FieldLabel htmlFor="offerAmount">
            Amount ({currency}
            {deal.dealType === "RENT" ? " per month" : ""})
          </FieldLabel>
          <Input
            id="offerAmount"
            inputMode="decimal"
            placeholder={
              deal.expectedValue
                ? String(Number(deal.expectedValue.amount))
                : "950000"
            }
            aria-invalid={Boolean(amountError)}
            {...form.register("amount")}
          />
          <FieldError
            errors={[amountError ? { message: amountError } : undefined]}
          />
        </Field>
        <Field>
          <FieldLabel htmlFor="offerConditions">
            Conditions (optional)
          </FieldLabel>
          <Textarea
            id="offerConditions"
            rows={3}
            maxLength={2000}
            placeholder="e.g. Subject to bank valuation"
            {...form.register("conditions")}
          />
        </Field>
        <Field data-invalid={Boolean(expiryError)}>
          <FieldLabel htmlFor="expiryDate">Expires (optional)</FieldLabel>
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              id="expiryDate"
              type="date"
              aria-invalid={Boolean(expiryError)}
              {...form.register("expiryDate")}
            />
            <Input
              id="expiryTime"
              type="time"
              aria-label="Expiry time"
              {...form.register("expiryTime")}
            />
          </div>
          <FieldDescription>
            A pending offer past this time expires on its own.
          </FieldDescription>
          <FieldError
            errors={[expiryError ? { message: expiryError } : undefined]}
          />
        </Field>
      </FieldGroup>
      <SheetFooter className="flex-row justify-end px-0">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton isPending={record.isPending}>
          {counterTo ? "Record counter-offer" : "Record offer"}
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}

/** Record an offer, or a counter to the pending one (offers.md §2, §4). */
export function OfferFormSheet({
  deal,
  counterTo,
  open,
  onOpenChange,
}: {
  deal: DealDetail;
  counterTo?: DealOffer;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {counterTo ? "Counter-offer" : "Record an offer"}
          </SheetTitle>
          <SheetDescription>
            {counterTo
              ? `Answer to ${formatMoney(counterTo.amount)} from the ${
                  counterTo.madeBy === "CLIENT" ? "client" : "owner"
                }. The counter comes from the ${
                  counterTo.madeBy === "CLIENT" ? "owner" : "client"
                }.`
              : `${deal.property.title}. One pending offer at a time.`}
          </SheetDescription>
        </SheetHeader>
        {open && (
          <OfferForm
            deal={deal}
            counterTo={counterTo}
            onDone={() => onOpenChange(false)}
          />
        )}
      </SheetContent>
    </Sheet>
  );
}

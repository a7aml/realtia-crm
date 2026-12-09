"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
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
import { type ContractInput, dealsApi } from "../api/deals-api";
import { describeDealError, fieldErrors } from "../error-messages";
import { useDealWrite } from "../hooks/use-deals";
import type { DealDetail } from "../types";

// Same limits as the API (12 digits, 2 decimals, above zero).
const AMOUNT = /^(?!0+(\.0+)?$)\d{1,12}(\.\d{1,2})?$/;
const money = (label: string, required: boolean) =>
  z
    .string()
    .trim()
    .refine(
      (value) =>
        (!required && value === "") || AMOUNT.test(value.replace(/,/g, "")),
      `Enter the ${label}, above 0.`,
    );

function schemaFor(isRental: boolean) {
  return z
    .object({
      price: money("price", true),
      deposit: money("deposit", false),
      startDate: z.string().min(1, "Choose the start date."),
      endDate: z.string(),
      terms: z.string().trim().max(10_000, "Use at most 10,000 characters."),
    })
    .superRefine((values, context) => {
      if (isRental && !values.endDate) {
        context.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "A rental needs an end date.",
        });
      }
      if (values.endDate && values.endDate <= values.startDate) {
        context.addIssue({
          code: "custom",
          path: ["endDate"],
          message: "The end date must be after the start date.",
        });
      }
    });
}
type Values = z.infer<ReturnType<typeof schemaFor>>;

/** A yyyy-mm-dd day as midnight in the viewer's time zone (ISO, offset). */
const dayToIso = (day: string) => new Date(`${day}T00:00:00`).toISOString();
const isoToDay = (iso: string) => {
  const date = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
};

function defaults(deal: DealDetail): Values {
  const contract = deal.contract;
  if (contract) {
    return {
      price: String(Number(contract.price.amount)),
      deposit: contract.deposit ? String(Number(contract.deposit.amount)) : "",
      startDate: isoToDay(contract.startDate),
      endDate: contract.endDate ? isoToDay(contract.endDate) : "",
      terms: contract.terms ?? "",
    };
  }
  const accepted = deal.offers.find((offer) => offer.status === "ACCEPTED");
  return {
    price: accepted ? String(Number(accepted.amount.amount)) : "",
    deposit: "",
    startDate: "",
    endDate: "",
    terms: "",
  };
}

function ContractForm({
  deal,
  onDone,
}: {
  deal: DealDetail;
  onDone: () => void;
}) {
  const isEdit = deal.contract !== null;
  const isRental = deal.dealType === "RENT";
  const write = useDealWrite((values: Values) => {
    const input: ContractInput = {
      type: isRental ? "RENTAL" : "SALE",
      price: values.price.replace(/,/g, ""),
      deposit: values.deposit ? values.deposit.replace(/,/g, "") : null,
      startDate: dayToIso(values.startDate),
      endDate: values.endDate ? dayToIso(values.endDate) : null,
      terms: values.terms || null,
    };
    if (!isEdit) return dealsApi.createContract(deal.id, input);
    // The type is fixed by the deal; a draft edit sends the rest.
    const changes: Partial<ContractInput> = { ...input };
    delete changes.type;
    return dealsApi.updateContract(deal.id, changes);
  });
  const form = useForm<Values>({
    resolver: zodResolver(schemaFor(isRental)),
    defaultValues: defaults(deal),
  });
  const { errors } = form.formState;
  const api = fieldErrors(write.error);
  const errorOf = (name: keyof Values) => errors[name]?.message ?? api[name];
  const hasFieldError = (
    ["price", "deposit", "startDate", "endDate"] as const
  ).some((name) => errorOf(name));
  const currency = deal.value?.currency ?? "SGD";
  const submit = form.handleSubmit((values) =>
    write.mutate(values, {
      onSuccess: () => {
        toast.success(isEdit ? "Contract saved" : "Contract drawn up");
        onDone();
      },
    }),
  );
  const text = (
    name: "price" | "deposit" | "startDate" | "endDate",
    label: string,
    props: Record<string, string>,
    hint?: string,
  ) => (
    <Field data-invalid={Boolean(errorOf(name))}>
      <FieldLabel htmlFor={`contract-${name}`}>{label}</FieldLabel>
      <Input
        id={`contract-${name}`}
        aria-invalid={Boolean(errorOf(name))}
        {...props}
        {...form.register(name)}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError
        errors={[errorOf(name) ? { message: errorOf(name) } : undefined]}
      />
    </Field>
  );

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-6 px-4">
      {write.error && !hasFieldError && (
        <FormError error={describeDealError(write.error)} />
      )}
      <FieldGroup>
        {text(
          "price",
          `${isRental ? "Monthly rent" : "Price"} (${currency})`,
          { inputMode: "decimal" },
          isEdit ? undefined : "Starts at the accepted offer.",
        )}
        {text("deposit", `Deposit (${currency}, optional)`, {
          inputMode: "decimal",
        })}
        <div className="grid gap-4 sm:grid-cols-2">
          {text("startDate", "Starts", { type: "date" })}
          {text("endDate", isRental ? "Ends" : "Ends (optional)", {
            type: "date",
          })}
        </div>
        <Field>
          <FieldLabel htmlFor="contract-terms">Terms (optional)</FieldLabel>
          <Textarea
            id="contract-terms"
            rows={4}
            maxLength={10_000}
            {...form.register("terms")}
          />
        </Field>
      </FieldGroup>
      <SheetFooter className="flex-row justify-end px-0">
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <SubmitButton isPending={write.isPending}>
          {isEdit ? "Save contract" : "Draw up contract"}
        </SubmitButton>
      </SheetFooter>
    </form>
  );
}

/** Draw up the contract, or edit the draft (contracts.md §2, §3). */
export function ContractFormSheet({
  deal,
  open,
  onOpenChange,
}: {
  deal: DealDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const isEdit = deal.contract !== null;
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full overflow-y-auto sm:max-w-md">
        <SheetHeader>
          <SheetTitle>
            {isEdit ? "Edit draft contract" : "Draw up the contract"}
          </SheetTitle>
          <SheetDescription>
            {deal.dealType === "RENT" ? "Rental" : "Sale"} contract for{" "}
            {deal.property.title}. It stays editable until it is sent.
          </SheetDescription>
        </SheetHeader>
        {open && (
          <ContractForm deal={deal} onDone={() => onOpenChange(false)} />
        )}
      </SheetContent>
    </Sheet>
  );
}

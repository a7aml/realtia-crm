"use client";

import type { ReactNode } from "react";
import {
  Controller,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from "react-hook-form";
import {
  Field,
  FieldDescription,
  FieldError,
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
import { Textarea } from "@/components/ui/textarea";
import type { PropertyFormValues } from "../schemas/property-schema";

type Name = keyof PropertyFormValues;

interface FormBits {
  register: UseFormRegister<PropertyFormValues>;
  control: Control<PropertyFormValues>;
  errors: FieldErrors<PropertyFormValues>;
}

export function TextInput({
  form,
  name,
  label,
  hint,
  inputMode,
}: {
  form: FormBits;
  name: Name;
  label: string;
  hint?: string;
  inputMode?: "numeric" | "decimal" | "text";
}) {
  const error = form.errors[name];
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Input
        id={name}
        autoComplete="off"
        inputMode={inputMode}
        aria-invalid={Boolean(error)}
        {...form.register(name)}
      />
      {hint && <FieldDescription>{hint}</FieldDescription>}
      <FieldError errors={[error]} />
    </Field>
  );
}

export function TextArea({
  form,
  name,
  label,
}: {
  form: FormBits;
  name: Name;
  label: string;
}) {
  const error = form.errors[name];
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Textarea
        id={name}
        rows={5}
        aria-invalid={Boolean(error)}
        {...form.register(name)}
      />
      <FieldError errors={[error]} />
    </Field>
  );
}

export function SelectInput({
  form,
  name,
  label,
  items,
  placeholder,
}: {
  form: FormBits;
  name: Name;
  label: string;
  items: { value: string; label: string }[];
  placeholder?: string;
}) {
  const error = form.errors[name];
  return (
    <Field data-invalid={Boolean(error)}>
      <FieldLabel htmlFor={name}>{label}</FieldLabel>
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => (
          <Select
            items={items}
            value={field.value || null}
            onValueChange={(next) => field.onChange(String(next))}
          >
            <SelectTrigger
              id={name}
              className="w-full"
              aria-invalid={Boolean(error)}
            >
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent>
              {items.map((item) => (
                <SelectItem key={item.value} value={item.value}>
                  {item.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}
      />
      <FieldError errors={[error]} />
    </Field>
  );
}

export function FormSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <fieldset className="flex flex-col gap-4">
      <legend className="mb-4 text-lg font-semibold">{title}</legend>
      {children}
    </fieldset>
  );
}

export type { FormBits };

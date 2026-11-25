"use client";

import { House, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldLabel,
  FieldTitle,
} from "@/components/ui/field";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import type { SignUpRole } from "../types";

interface RoleOption {
  value: SignUpRole;
  title: string;
  description: string;
  icon: LucideIcon;
}

const ROLE_OPTIONS: RoleOption[] = [
  {
    value: "CLIENT",
    title: "Client",
    description: "Buy or rent a property with an agent.",
    icon: Search,
  },
  {
    value: "OWNER",
    title: "Owner",
    description: "Sell or let a property you own.",
    icon: House,
  },
];

interface RolePickerProps {
  value: SignUpRole | undefined;
  onChange: (role: SignUpRole) => void;
  isInvalid: boolean;
}

export function RolePicker({ value, onChange, isInvalid }: RolePickerProps) {
  return (
    <RadioGroup
      value={value ?? null}
      onValueChange={(next) => onChange(next as SignUpRole)}
      aria-invalid={isInvalid}
      className="grid gap-2 sm:grid-cols-2"
    >
      {ROLE_OPTIONS.map((option) => (
        <FieldLabel key={option.value} htmlFor={`role-${option.value}`}>
          <Field orientation="horizontal">
            <FieldContent>
              <FieldTitle>
                <option.icon
                  className="size-4 text-muted-foreground"
                  aria-hidden="true"
                />
                {option.title}
              </FieldTitle>
              <FieldDescription>{option.description}</FieldDescription>
            </FieldContent>
            <RadioGroupItem value={option.value} id={`role-${option.value}`} />
          </Field>
        </FieldLabel>
      ))}
    </RadioGroup>
  );
}

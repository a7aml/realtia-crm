import { z } from "zod";
import { PASSWORD_MIN_LENGTH } from "@/features/auth/schemas/auth-schemas";

// Same limits as the API (CreateAgentDto); the API re-checks everything.
const PHONE = /^\+?[0-9 ()-]{6,30}$/;
const RATE = /^\d{1,3}(\.\d{1,2})?$/;

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .max(max, `Use at most ${max} characters.`);

/** A percent from 0 to 100 with up to 2 decimals (commissions.md §1). */
const rate = (example: string) =>
  z
    .string()
    .trim()
    .regex(RATE, `Enter a percentage with up to 2 decimals, e.g. ${example}.`)
    .refine((value) => Number(value) <= 100, "Use a rate from 0 to 100.");

export const agentFormSchema = z.object({
  firstName: text("first name", 100),
  lastName: text("last name", 100),
  email: text("email address", 255).pipe(
    z.email("Enter a valid email address."),
  ),
  phone: z
    .string()
    .trim()
    .regex(PHONE, "Enter a phone number, e.g. +65 9123 4567."),
  licenseNumber: z.string().trim().max(50, "Use at most 50 characters."),
  saleCommissionRate: rate("2"),
  rentalCommissionRate: rate("100"),
  /** Create only. Empty means "generate one". */
  temporaryPassword: z
    .string()
    .refine(
      (value) => value === "" || value.length >= PASSWORD_MIN_LENGTH,
      `Use at least ${PASSWORD_MIN_LENGTH} characters, or leave it empty to generate one.`,
    ),
});

export type AgentFormValues = z.infer<typeof agentFormSchema>;

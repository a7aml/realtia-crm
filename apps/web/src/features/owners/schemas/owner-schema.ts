import { z } from "zod";

// Same limits as the API (CreateOwnerDto); the API re-checks everything,
// including whether the phone is a real number.
const PHONE = /^\+?[0-9 ()-]{6,30}$/;
const MAX_NOTES = 5000;

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .max(max, `Use at most ${max} characters.`);

const CONTACT_MESSAGE = "Enter an email or a phone number.";

export const ownerFormSchema = z
  .object({
    type: z.enum(["SELLER", "LANDLORD", "BOTH"], "Choose the owner type."),
    firstName: text("first name", 100),
    lastName: text("last name", 100),
    email: z
      .string()
      .trim()
      .max(255, "Use at most 255 characters.")
      .refine(
        (value) => value === "" || z.email().safeParse(value).success,
        "Enter a valid email address.",
      ),
    phone: z
      .string()
      .trim()
      .refine(
        (value) => value === "" || PHONE.test(value),
        "Enter a phone number, e.g. 9123 4567 or +65 9123 4567.",
      ),
    notes: z
      .string()
      .trim()
      .max(MAX_NOTES, `Use at most ${MAX_NOTES} characters.`),
  })
  // owners.md §2: at least one way to reach the owner.
  .superRefine((values, context) => {
    if (values.email || values.phone) return;
    for (const path of ["email", "phone"] as const) {
      context.addIssue({
        code: "custom",
        path: [path],
        message: CONTACT_MESSAGE,
      });
    }
  });

export type OwnerFormValues = z.infer<typeof ownerFormSchema>;

import { z } from "zod";

// Same limits as the API; the API re-checks everything, including whether
// the phone is a real number.
const PHONE = /^\+?[0-9 ()-]{6,30}$/;
const CONTACT_MESSAGE = "Enter an email or a phone number.";

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .max(max, `Use at most ${max} characters.`);

export const clientFormSchema = z
  .object({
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
    intent: z.enum(["BUY", "RENT", "BOTH"]),
    // lead-sources.md §3: every client has a source ("Other" if unsure).
    leadSourceId: z.string().min(1, "Choose where the client came from."),
    notes: z.string().trim().max(5000, "Use at most 5000 characters."),
  })
  // clients.md §2: at least one way to reach the client.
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

export type ClientFormValues = z.infer<typeof clientFormSchema>;

const AMOUNT = /^\d{1,12}(\.\d{1,2})?$/;
const SIZE = /^\d{1,6}(\.\d{1,2})?$/;
const ROOMS = /^\d{1,2}$/;

const optional = (pattern: RegExp, message: string) =>
  z
    .string()
    .trim()
    .refine((value) => value === "" || pattern.test(value), message);

const above = (min: string, max: string) =>
  min !== "" && max !== "" && Number(min) > Number(max);

/** Preferences (clients.md §5); min ≤ max for budget, bedrooms and size. */
export const preferencesFormSchema = z
  .object({
    listingType: z.enum(["ANY", "SALE", "RENT"]),
    minBudget: optional(AMOUNT, "Enter an amount, e.g. 800000."),
    maxBudget: optional(AMOUNT, "Enter an amount, e.g. 1500000."),
    propertyTypes: z.array(z.string()),
    areas: z.string(),
    minBedrooms: optional(ROOMS, "Enter a number of bedrooms."),
    maxBedrooms: optional(ROOMS, "Enter a number of bedrooms."),
    minBathrooms: optional(ROOMS, "Enter a number of bathrooms."),
    minSizeSqm: optional(SIZE, "Enter a size in m²."),
    maxSizeSqm: optional(SIZE, "Enter a size in m²."),
    mustHaves: z.string(),
    moveInDate: z.string(),
  })
  .superRefine((values, context) => {
    const ranges = [
      ["minBudget", "maxBudget", "budget"],
      ["minBedrooms", "maxBedrooms", "bedrooms"],
      ["minSizeSqm", "maxSizeSqm", "size"],
    ] as const;
    for (const [min, max, label] of ranges) {
      if (above(values[min], values[max])) {
        context.addIssue({
          code: "custom",
          path: [max],
          message: `The highest ${label} must be at least the lowest.`,
        });
      }
    }
  });

export type PreferencesFormValues = z.infer<typeof preferencesFormSchema>;

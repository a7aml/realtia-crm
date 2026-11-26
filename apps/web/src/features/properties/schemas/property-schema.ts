import { z } from "zod";

// Same limits as the API (CreatePropertyDto); the API re-checks everything.
const PRICE = /^\d{1,12}(\.\d{1,2})?$/;
const SIZE = /^\d{1,6}(\.\d{1,2})?$/;
const WHOLE = /^\d{1,4}$/;
const MAX_FEATURES = 30;

const text = (label: string, max: number) =>
  z
    .string()
    .trim()
    .min(1, `Enter the ${label}.`)
    .max(max, `Use at most ${max} characters.`);

const optionalText = (max: number) =>
  z.string().trim().max(max, `Use at most ${max} characters.`);

/** Empty, or a whole number in range. */
const optionalWhole = (label: string, min: number, max: number) =>
  z
    .string()
    .trim()
    .refine(
      (value) =>
        value === "" ||
        (WHOLE.test(value) && Number(value) >= min && Number(value) <= max),
      `Enter ${label} from ${min} to ${max}.`,
    );

export const propertyFormSchema = z.object({
  ownerId: z.string().min(1, "Choose the owner."),
  listingType: z.enum(["SALE", "RENT"]),
  propertyType: z.enum([
    "APARTMENT",
    "CONDO",
    "HOUSE",
    "TOWNHOUSE",
    "VILLA",
    "STUDIO",
    "COMMERCIAL",
    "LAND",
    "OTHER",
  ]),
  title: text("title", 200),
  description: optionalText(10_000),
  price: z
    .string()
    .trim()
    .refine(
      (value) => PRICE.test(value) && Number(value) > 0,
      "Enter a price above 0, e.g. 1850000.",
    ),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{3}$/, "Use a 3-letter currency code, e.g. SGD."),
  addressLine: text("address", 255),
  district: optionalText(100),
  city: text("city", 100),
  postalCode: optionalText(20),
  country: z
    .string()
    .trim()
    .regex(/^[A-Za-z]{2}$/, "Use a 2-letter country code, e.g. SG."),
  bedrooms: optionalWhole("bedrooms", 0, 50),
  bathrooms: optionalWhole("bathrooms", 0, 50),
  sizeSqm: z
    .string()
    .trim()
    .refine(
      (value) => value === "" || (SIZE.test(value) && Number(value) > 0),
      "Enter the size in m², e.g. 110.5.",
    ),
  yearBuilt: optionalWhole("a year", 1800, 2100),
  features: z
    .string()
    .refine(
      (value) =>
        value.split(",").filter((item) => item.trim()).length <= MAX_FEATURES,
      `List at most ${MAX_FEATURES} features.`,
    ),
});

export type PropertyFormValues = z.infer<typeof propertyFormSchema>;

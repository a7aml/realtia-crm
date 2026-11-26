import { z } from "zod";

const envSchema = z.object({
  NEXT_PUBLIC_SOCKET_URL: z.url(),
  // Public account name only; the API key and secret stay on the API.
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME: z.string().min(1),
});

// Each variable is referenced by its full name so Next.js can inline it
// into the client bundle at build time.
const result = envSchema.safeParse({
  NEXT_PUBLIC_SOCKET_URL: process.env.NEXT_PUBLIC_SOCKET_URL,
  NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME:
    process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
});

if (!result.success) {
  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment variables:\n${problems}`);
}

/** Public (browser-safe) configuration. Never put secrets here. */
export const env = result.data;

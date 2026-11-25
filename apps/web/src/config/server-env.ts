import { z } from "zod";

/**
 * Server-only configuration, read by next.config.ts. Not prefixed with
 * NEXT_PUBLIC_, so it never reaches the browser.
 */
const serverEnvSchema = z.object({
  // Where the web server forwards /api/* requests (the NestJS API).
  API_ORIGIN: z.url(),
});

const result = serverEnvSchema.safeParse({
  API_ORIGIN: process.env.API_ORIGIN,
});

if (!result.success) {
  const problems = result.error.issues
    .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
    .join("\n");
  throw new Error(`Invalid environment variables:\n${problems}`);
}

export const serverEnv = result.data;

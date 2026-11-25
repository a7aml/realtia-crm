// Creates an admin account. Admins can never sign up through the app.
// Usage (from apps/api): npm run admin:create
// Uses DIRECT_URL, so it also works against production when run by the owner.
import { stdin, stdout } from 'node:process';
import { createInterface } from 'node:readline/promises';
import { PrismaPg } from '@prisma/adapter-pg';
import { z } from 'zod';
import { hashPassword } from '../src/common/security/password-hasher.js';
import { findPasswordProblem } from '../src/common/security/password-policy.js';
import { normalizeEmail } from '../src/common/utils/normalize-email.js';
import {
  PrismaClient,
  UserRole,
  UserStatus,
} from '../src/generated/prisma/client.js';

const ENTER = '\r';
const NEWLINE = '\n';
const CTRL_C = '\u0003';
const BACKSPACE = ['\u0008', '\u007f'];

interface Prompter {
  ask(question: string): Promise<string>;
  askHidden(question: string): Promise<string>;
}

/** Interactive prompts in a terminal; one line per question when piped. */
async function createPrompter(): Promise<Prompter> {
  if (stdin.isTTY) {
    return { ask, askHidden };
  }
  let input = '';
  for await (const chunk of stdin) {
    input += String(chunk);
  }
  const lines = input.split(/\r?\n/);
  const next = (question: string) => {
    stdout.write(`${question}\n`);
    return Promise.resolve((lines.shift() ?? '').trim());
  };
  return { ask: next, askHidden: next };
}

/** Reads a line in a terminal without echoing it. */
async function askHidden(question: string): Promise<string> {
  stdout.write(question);
  stdin.setRawMode(true);
  stdin.resume();
  stdin.setEncoding('utf8');
  let value = '';
  try {
    for await (const chunk of stdin) {
      for (const char of String(chunk)) {
        if (char === CTRL_C) throw new Error('Cancelled.');
        if (char === ENTER || char === NEWLINE) return value;
        value = BACKSPACE.includes(char) ? value.slice(0, -1) : value + char;
      }
    }
    return value;
  } finally {
    stdin.setRawMode(false);
    stdin.pause();
    stdout.write(NEWLINE);
  }
}

async function ask(question: string): Promise<string> {
  const readline = createInterface({ input: stdin, output: stdout });
  try {
    return (await readline.question(question)).trim();
  } finally {
    readline.close();
  }
}

async function readAdminDetails() {
  const prompt = await createPrompter();
  const email = normalizeEmail(await prompt.ask('Admin email: '));
  if (!z.email().safeParse(email).success) {
    throw new Error('Enter a valid email address.');
  }
  const firstName = await prompt.ask('First name: ');
  const lastName = await prompt.ask('Last name: ');
  if (!firstName || !lastName) throw new Error('Enter a first and last name.');
  const password = await prompt.askHidden('Password (hidden): ');
  const problem = findPasswordProblem(password, email);
  if (problem) throw new Error(problem);
  if ((await prompt.askHidden('Repeat password: ')) !== password) {
    throw new Error('The passwords do not match.');
  }
  return { email, firstName, lastName, password };
}

async function main(): Promise<void> {
  const connectionString = process.env.DIRECT_URL;
  if (!connectionString) throw new Error('DIRECT_URL is not set.');
  const details = await readAdminDetails();
  const prisma = new PrismaClient({
    adapter: new PrismaPg({ connectionString }),
  });
  try {
    if (await prisma.user.findUnique({ where: { email: details.email } })) {
      throw new Error('An account with this email already exists.');
    }
    await prisma.user.create({
      data: {
        email: details.email,
        firstName: details.firstName,
        lastName: details.lastName,
        passwordHash: await hashPassword(details.password),
        role: UserRole.ADMIN,
        status: UserStatus.ACTIVE,
        emailVerifiedAt: new Date(),
      },
    });
    stdout.write(
      `Admin ${details.email} created. Sign in at /admin/sign-in.\n`,
    );
  } finally {
    await prisma.$disconnect();
  }
}

try {
  process.loadEnvFile();
} catch {
  // No .env file: rely on the environment.
}
main().catch((error: unknown) => {
  process.stderr.write(
    `Could not create the admin: ${error instanceof Error ? error.message : String(error)}\n`,
  );
  process.exitCode = 1;
});

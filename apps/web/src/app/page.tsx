import { Briefcase, House, Search } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { BrandLink } from "@/components/brand-link";
import { buttonVariants } from "@/components/ui/button";

interface Audience {
  title: string;
  description: string;
  icon: LucideIcon;
}

const AUDIENCES: Audience[] = [
  {
    title: "Clients",
    description:
      "Create an account to work with your agent on buying or renting a property.",
    icon: Search,
  },
  {
    title: "Owners",
    description:
      "Create an account to work with your agent on selling or letting your property.",
    icon: House,
  },
  {
    title: "Agents",
    description:
      "Your agency gives you access. Sign in with the account it created for you.",
    icon: Briefcase,
  },
];

export default function HomePage() {
  return (
    <div className="flex flex-1 flex-col">
      <header className="flex items-center justify-between gap-4 px-4 py-4 sm:px-8">
        <BrandLink />
        <nav aria-label="Account" className="flex items-center gap-2">
          <Link
            href="/sign-in"
            className={buttonVariants({ variant: "ghost" })}
          >
            Sign in
          </Link>
          <Link href="/sign-up" className={buttonVariants()}>
            Create account
          </Link>
        </nav>
      </header>

      <main className="flex flex-1 flex-col px-4 sm:px-8">
        <div className="mx-auto flex w-full max-w-5xl flex-col gap-12 py-16 sm:py-24">
          <section className="flex max-w-xl flex-col gap-4">
            <h1 className="text-2xl font-semibold text-balance">
              Real estate CRM for agents, clients and owners
            </h1>
            <p className="text-sm text-muted-foreground">
              Realtia keeps agents, the clients they help and the property
              owners they represent working from the same information.
            </p>
          </section>

          <section aria-labelledby="audiences" className="flex flex-col gap-6">
            <h2 id="audiences" className="text-lg font-semibold">
              Who it is for
            </h2>
            <ul className="grid gap-8 sm:grid-cols-3">
              {AUDIENCES.map(({ title, description, icon: Icon }) => (
                <li key={title} className="flex flex-col gap-2">
                  <Icon className="size-6 text-primary" aria-hidden="true" />
                  <h3 className="text-base font-semibold">{title}</h3>
                  <p className="text-sm text-muted-foreground">{description}</p>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </main>

      <footer className="border-t px-4 py-6 text-sm text-muted-foreground sm:px-8">
        Realtia
      </footer>
    </div>
  );
}

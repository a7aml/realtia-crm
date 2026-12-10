import { ArrowRight, Check, ChevronDown } from "lucide-react";
import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "cn";
import { BrandLink } from "@/components/brand-link";
import { buttonVariants } from "@/components/ui/button";
import {
  AUDIENCE_SECTIONS,
  type AudienceSection,
  FEATURES,
  NAV_LINKS,
  PRIVACY,
  QUESTIONS,
  STEPS,
} from "../content";
import { InView } from "./in-view";
import { LatestListings } from "./latest-listings";
import { Screenshot } from "./screenshot";

/** The page's content width, shared by every section. */
const CONTAINER = "mx-auto w-full max-w-6xl px-4 sm:px-8";

function Header() {
  return (
    <header className="sticky top-0 z-10 border-b bg-card">
      <div className={cn(CONTAINER, "flex items-center gap-6 py-3")}>
        <BrandLink />
        <nav aria-label="Sections" className="hidden md:block">
          <ul className="flex items-center gap-1">
            {NAV_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="rounded-md px-3 py-1.5 text-sm text-muted-foreground outline-none transition-colors duration-(--motion-fast) hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {link.label}
                </a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Account" className="ml-auto flex items-center gap-2">
          <Link
            href="/sign-in"
            className={buttonVariants({ variant: "ghost" })}
          >
            Sign in
          </Link>
          <Link
            href="/sign-up"
            className={buttonVariants({ variant: "outline" })}
          >
            Create account
          </Link>
        </nav>
      </div>
    </header>
  );
}

/** A section's heading block: a small label, the title and one sentence. */
function SectionHeading({
  id,
  eyebrow,
  title,
  description,
}: {
  id: string;
  eyebrow: string;
  title: string;
  description: string;
}) {
  return (
    <div className="flex max-w-2xl flex-col gap-2">
      <p className="text-sm font-medium text-primary">{eyebrow}</p>
      <h2 id={id} className="text-lg font-semibold text-balance">
        {title}
      </h2>
      <p className="text-sm text-muted-foreground">{description}</p>
    </div>
  );
}

/** A full-width band of the page; `tinted` alternates the background. */
function Band({
  id,
  labelledBy,
  tinted = false,
  children,
}: {
  id?: string;
  labelledBy: string;
  tinted?: boolean;
  children: ReactNode;
}) {
  return (
    <section
      id={id}
      aria-labelledby={labelledBy}
      // Anchored sections stop below the sticky header.
      className={cn(
        "scroll-mt-16 py-16 sm:py-24",
        tinted && "border-y bg-card",
      )}
    >
      <div className={cn(CONTAINER, "flex flex-col gap-12")}>{children}</div>
    </section>
  );
}

function Hero() {
  return (
    <section aria-labelledby="hero-title" className="py-16 sm:py-24">
      <div className={cn(CONTAINER, "flex flex-col gap-12")}>
        <div className="flex max-w-2xl flex-col gap-4">
          <p className="text-sm font-medium text-primary">Real estate CRM</p>
          <h1 id="hero-title" className="text-2xl font-semibold text-balance">
            One place for the agency, its clients and the owners it represents
          </h1>
          <p className="text-sm text-muted-foreground">
            Realtia keeps listings, viewings, deals and messages in shared
            records. Agents run their day from it, clients follow their search
            and owners follow their property, all from the same information.
          </p>
          <div className="flex flex-wrap gap-3 pt-2">
            <Link href="/listings" className={buttonVariants()}>
              Browse listings
              <ArrowRight aria-hidden="true" />
            </Link>
            <Link
              href="/sign-up"
              className={buttonVariants({ variant: "outline" })}
            >
              Create account
            </Link>
          </div>
        </div>
        <Screenshot
          src="/landing/agent-deals.webp"
          alt="An agent's deals board: deals in columns from New to Contract, with each deal's client and value."
          sizes="(min-width: 1152px) 1088px, 100vw"
          preload
        />
      </div>
    </section>
  );
}

function Features() {
  return (
    <Band id="features" labelledBy="features-title" tinted>
      <SectionHeading
        id="features-title"
        eyebrow="What Realtia does"
        title="Everything a sale or rental needs, from first contact to signed contract"
        description="Each part is linked to the others, so nothing is typed twice and nothing gets lost between people."
      />
      <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {FEATURES.map(({ title, description, icon: Icon }, index) => (
          <li key={title}>
            <InView index={index} className="flex flex-col gap-2">
              <Icon className="size-6 text-primary" aria-hidden="true" />
              <h3 className="text-base font-semibold">{title}</h3>
              <p className="text-sm text-muted-foreground">{description}</p>
            </InView>
          </li>
        ))}
      </ul>
    </Band>
  );
}

function Audience({
  section,
  reversed,
}: {
  section: AudienceSection;
  reversed: boolean;
}) {
  const titleId = `${section.id}-title`;
  return (
    <Band id={section.id} labelledBy={titleId} tinted={reversed}>
      <div className="grid items-center gap-12 lg:grid-cols-2">
        <div className={cn("flex flex-col gap-6", reversed && "lg:order-last")}>
          <SectionHeading
            id={titleId}
            eyebrow={section.eyebrow}
            title={section.title}
            description={section.description}
          />
          <ul className="flex flex-col gap-3">
            {section.points.map((point) => (
              <li key={point} className="flex gap-3 text-sm">
                <Check
                  className="mt-0.5 size-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                {point}
              </li>
            ))}
          </ul>
        </div>
        <InView>
          <Screenshot
            src={section.image.src}
            alt={section.image.alt}
            sizes="(min-width: 1024px) 512px, 100vw"
          />
        </InView>
      </div>
    </Band>
  );
}

function HowItWorks() {
  return (
    <Band id="how-it-works" labelledBy="how-title">
      <SectionHeading
        id="how-title"
        eyebrow="How it works"
        title="Three steps to working together"
        description="No setup for clients and owners beyond creating an account."
      />
      <ol className="grid gap-10 md:grid-cols-3">
        {STEPS.map((step, index) => (
          <li key={step.title}>
            <InView index={index} className="flex flex-col gap-3">
              <span
                className="flex size-8 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary tabular-nums"
                aria-hidden="true"
              >
                {index + 1}
              </span>
              <h3 className="text-base font-semibold">{step.title}</h3>
              <p className="text-sm text-muted-foreground">
                {step.description}
              </p>
            </InView>
          </li>
        ))}
      </ol>
    </Band>
  );
}

function Listings() {
  return (
    <Band id="listings" labelledBy="listings-title" tinted>
      <SectionHeading
        id="listings-title"
        eyebrow="On the market"
        title="The newest homes for sale and rent"
        description="Live from the listings page. Browse them all without an account."
      />
      <LatestListings />
    </Band>
  );
}

function Privacy() {
  return (
    <Band id="privacy" labelledBy="privacy-title">
      <SectionHeading
        id="privacy-title"
        eyebrow="Privacy and security"
        title="Personal data stays with the people it belongs to"
        description="Built for the trust a property deal needs, and for personal data protection rules."
      />
      <ul className="grid gap-x-8 gap-y-10 sm:grid-cols-2">
        {PRIVACY.map(({ title, description, icon: Icon }, index) => (
          <li key={title}>
            <InView index={index} className="flex gap-4">
              <Icon
                className="size-6 shrink-0 text-primary"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1">
                <h3 className="text-base font-semibold">{title}</h3>
                <p className="text-sm text-muted-foreground">{description}</p>
              </div>
            </InView>
          </li>
        ))}
      </ul>
    </Band>
  );
}

function Questions() {
  return (
    <Band id="questions" labelledBy="questions-title" tinted>
      <SectionHeading
        id="questions-title"
        eyebrow="Questions"
        title="Common questions"
        description="About accounts, agents and your data."
      />
      <div className="max-w-3xl divide-y rounded-lg border bg-background">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-4 rounded-lg px-4 py-4 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown
                className="size-4 shrink-0 text-muted-foreground transition-transform duration-(--motion-base) ease-enter group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>
            <p className="px-4 pb-4 text-sm text-muted-foreground">{answer}</p>
          </details>
        ))}
      </div>
    </Band>
  );
}

function ClosingCall() {
  return (
    <section aria-labelledby="start-title" className="py-16 sm:py-24">
      <div className={cn(CONTAINER, "flex flex-col items-start gap-4")}>
        <h2 id="start-title" className="text-lg font-semibold">
          Ready to start?
        </h2>
        <p className="max-w-2xl text-sm text-muted-foreground">
          Look at the homes on the market now, or create an account to save them
          and book viewings with your agent.
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Link href="/listings" className={buttonVariants()}>
            Browse listings
            <ArrowRight aria-hidden="true" />
          </Link>
          <Link
            href="/sign-up"
            className={buttonVariants({ variant: "outline" })}
          >
            Create account
          </Link>
          <Link
            href="/sign-in"
            className={buttonVariants({ variant: "ghost" })}
          >
            Sign in
          </Link>
        </div>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t bg-card">
      <div
        className={cn(
          CONTAINER,
          "flex flex-col gap-4 py-8 sm:flex-row sm:items-center sm:justify-between",
        )}
      >
        <div className="flex flex-col gap-1">
          <BrandLink />
          <p className="text-sm text-muted-foreground">
            Real estate CRM for agents, clients and property owners.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="flex flex-wrap gap-x-6 gap-y-2 text-sm">
            {[
              { href: "/listings", label: "Listings" },
              { href: "/sign-in", label: "Sign in" },
              { href: "/sign-up", label: "Create account" },
            ].map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="rounded-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </footer>
  );
}

/** The public home page: what Realtia does, for whom, and where to start. */
export function LandingPage() {
  return (
    <div className="flex flex-1 flex-col">
      <Header />
      <main className="flex-1">
        <Hero />
        <Features />
        {AUDIENCE_SECTIONS.map((section, index) => (
          <Audience
            key={section.id}
            section={section}
            // Features above is tinted: start plain, then alternate.
            reversed={index % 2 === 1}
          />
        ))}
        <HowItWorks />
        <Listings />
        <Privacy />
        <Questions />
        <ClosingCall />
      </main>
      <Footer />
    </div>
  );
}

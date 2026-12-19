import type { ReactNode } from "react";
import { BrandLink } from "@/components/brand-link";
import { Card } from "@/components/ui/card";

interface AuthPageProps {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
  /** "card": the form in a centered card (sign-in, sign-up). */
  variant?: "plain" | "card";
}

/** Layout for sign-in, sign-up and email pages: brand, title, one column. */
export function AuthPage({
  title,
  description,
  children,
  footer,
  variant = "plain",
}: AuthPageProps) {
  const heading = (
    <div className="flex flex-col gap-2">
      <h1 className="text-2xl font-semibold text-balance">{title}</h1>
      {description && (
        <p className="text-sm text-muted-foreground">{description}</p>
      )}
    </div>
  );

  if (variant === "card") {
    return (
      <main className="flex flex-1 flex-col items-center px-4 py-12 sm:py-20">
        <div className="flex w-full max-w-md flex-col items-center gap-8">
          <BrandLink />
          <Card className="w-full gap-8 px-6 py-8 sm:px-8">
            {heading}
            {children}
          </Card>
          {footer && (
            <div className="text-center text-sm text-muted-foreground">
              {footer}
            </div>
          )}
        </div>
      </main>
    );
  }

  return (
    <div className="flex flex-1 flex-col">
      <header className="px-4 py-4 sm:px-8">
        <BrandLink />
      </header>
      <main className="flex flex-1 justify-center px-4 pt-8 pb-16 sm:pt-16">
        <div className="flex w-full max-w-sm flex-col gap-8">
          {heading}
          {children}
          {footer && (
            <div className="text-sm text-muted-foreground">{footer}</div>
          )}
        </div>
      </main>
    </div>
  );
}

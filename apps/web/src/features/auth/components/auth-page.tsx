import type { ReactNode } from "react";
import { BrandLink } from "@/components/brand-link";

interface AuthPageProps {
  title: string;
  description?: string;
  children: ReactNode;
  footer?: ReactNode;
}

/** Layout for sign-in, sign-up and email pages: brand, title, one column. */
export function AuthPage({
  title,
  description,
  children,
  footer,
}: AuthPageProps) {
  return (
    <div className="flex flex-1 flex-col">
      <header className="px-4 py-4 sm:px-8">
        <BrandLink />
      </header>
      <main className="flex flex-1 justify-center px-4 pt-8 pb-16 sm:pt-16">
        <div className="flex w-full max-w-sm flex-col gap-8">
          <div className="flex flex-col gap-2">
            <h1 className="text-2xl font-semibold text-balance">{title}</h1>
            {description && (
              <p className="text-sm text-muted-foreground">{description}</p>
            )}
          </div>
          {children}
          {footer && (
            <div className="text-sm text-muted-foreground">{footer}</div>
          )}
        </div>
      </main>
    </div>
  );
}

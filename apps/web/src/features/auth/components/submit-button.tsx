import { Loader2 } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";

interface SubmitButtonProps {
  isPending: boolean;
  children: ReactNode;
}

/** The form's primary action, with a spinner and disabled state while sending. */
export function SubmitButton({ isPending, children }: SubmitButtonProps) {
  return (
    <Button type="submit" disabled={isPending} aria-busy={isPending}>
      {isPending && <Loader2 className="animate-spin" aria-hidden="true" />}
      {children}
    </Button>
  );
}

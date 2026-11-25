import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import type { ErrorDescription } from "../error-messages";

interface FormErrorProps {
  error: ErrorDescription;
  /** An action that fixes the problem, e.g. "Send a new link". */
  action?: ReactNode;
}

/** A form-level error. Shows a reference id for unexpected errors. */
export function FormError({ error, action }: FormErrorProps) {
  return (
    <Alert variant="destructive">
      <CircleAlert aria-hidden="true" />
      <AlertDescription className="flex flex-col gap-2">
        <span>{error.message}</span>
        {error.requestId && (
          <span className="text-xs">Reference: {error.requestId}</span>
        )}
        {action}
      </AlertDescription>
    </Alert>
  );
}

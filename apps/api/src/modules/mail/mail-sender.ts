export interface EmailVerificationMessage {
  to: string;
  firstName: string;
  verificationUrl: string;
}

export interface SignUpAttemptMessage {
  to: string;
}

/**
 * Port for sending emails (Adapter pattern). Business code depends on this,
 * never on a provider SDK, so swapping providers touches no business code.
 */
export abstract class MailSender {
  abstract sendEmailVerification(
    message: EmailVerificationMessage,
  ): Promise<void>;

  /** Sent when someone signs up with an email that already has an account. */
  abstract sendSignUpAttemptNotice(
    message: SignUpAttemptMessage,
  ): Promise<void>;
}

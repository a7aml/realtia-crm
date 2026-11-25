import {
  type EmailVerificationMessage,
  MailSender,
  type SignUpAttemptMessage,
} from '../../src/modules/mail/mail-sender.js';

/** Captures emails so tests can follow links instead of reading logs. */
export class FakeMailSender extends MailSender {
  readonly verifications: EmailVerificationMessage[] = [];
  readonly signUpAttemptNotices: SignUpAttemptMessage[] = [];

  sendEmailVerification(message: EmailVerificationMessage): Promise<void> {
    this.verifications.push(message);
    return Promise.resolve();
  }

  sendSignUpAttemptNotice(message: SignUpAttemptMessage): Promise<void> {
    this.signUpAttemptNotices.push(message);
    return Promise.resolve();
  }

  /** The token from the latest verification link sent to `email`. */
  lastVerificationToken(email: string): string {
    const message = this.verifications.findLast(({ to }) => to === email);
    if (!message) {
      throw new Error(`No verification email was sent to ${email}`);
    }
    return new URLSearchParams(
      new URL(message.verificationUrl).hash.slice(1),
    ).get('token') as string;
  }

  reset(): void {
    this.verifications.length = 0;
    this.signUpAttemptNotices.length = 0;
  }
}

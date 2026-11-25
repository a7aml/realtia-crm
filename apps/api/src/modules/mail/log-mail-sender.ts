import { Logger } from '@nestjs/common';
import {
  type EmailVerificationMessage,
  MailSender,
  type SignUpAttemptMessage,
} from './mail-sender.js';

/**
 * Development adapter: writes emails to the log instead of sending them.
 * Never used in production (MailModule refuses to start), because the
 * messages contain single-use links that must not end up in logs.
 */
export class LogMailSender extends MailSender {
  private readonly logger = new Logger(LogMailSender.name);

  sendEmailVerification(message: EmailVerificationMessage): Promise<void> {
    this.logger.log({
      msg: 'Development email: verify your email',
      to: message.to,
      verificationUrl: message.verificationUrl,
    });
    return Promise.resolve();
  }

  sendSignUpAttemptNotice(message: SignUpAttemptMessage): Promise<void> {
    this.logger.log({
      msg: 'Development email: someone tried to sign up with your email',
      to: message.to,
    });
    return Promise.resolve();
  }
}

import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../../common/auth/auth-user.js';
import {
  generateToken,
  hashToken,
} from '../../../common/security/secure-token.js';
import { AppConfigService } from '../../../config/app-config.service.js';
import { MailSender } from '../../mail/mail-sender.js';
import { UsersService } from '../../users/users.service.js';
import { authErrors } from '../auth.errors.js';
import { VerificationTokenRepository } from '../repositories/verification-token.repository.js';

const HOUR_MS = 60 * 60 * 1000;
const VERIFY_EMAIL_PATH = '/verify-email';

@Injectable()
export class EmailVerificationService {
  constructor(
    private readonly tokens: VerificationTokenRepository,
    private readonly users: UsersService,
    private readonly mail: MailSender,
    private readonly config: AppConfigService,
  ) {}

  async send(user: AuthUser): Promise<void> {
    const token = generateToken();
    const ttlMs = this.config.auth.emailVerificationTtlHours * HOUR_MS;
    await this.tokens.replaceEmailVerification(
      user.id,
      this.hash(token),
      new Date(Date.now() + ttlMs),
    );
    await this.mail.sendEmailVerification({
      to: user.email,
      firstName: user.firstName,
      verificationUrl: this.buildLink(token),
    });
  }

  /** Sends a new link only to an unverified account; silent otherwise. */
  async resend(email: string): Promise<void> {
    const user = await this.users.findUnverified(email);
    if (user) {
      await this.send(user);
    }
  }

  async verify(token: string): Promise<void> {
    const userId = await this.tokens.consumeEmailVerification(this.hash(token));
    if (!userId) {
      throw authErrors.verificationLinkInvalid();
    }
    await this.users.markEmailVerified(userId);
  }

  /**
   * The token goes in the URL fragment: browsers never send the fragment to
   * a server or in the Referer header, so it stays out of access logs.
   */
  private buildLink(token: string): string {
    const url = new URL(VERIFY_EMAIL_PATH, this.config.webAppUrl);
    url.hash = `token=${token}`;
    return url.toString();
  }

  private hash(token: string): string {
    return hashToken(token, this.config.auth.tokenHashSecret);
  }
}

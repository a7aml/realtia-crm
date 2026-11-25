import { Injectable } from '@nestjs/common';
import { VerificationTokenType } from '../../../generated/prisma/client.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

const EMAIL_VERIFICATION = VerificationTokenType.EMAIL_VERIFICATION;

@Injectable()
export class VerificationTokenRepository {
  constructor(private readonly prisma: PrismaService) {}

  /** Stores a new email-verification token and drops any older unused one. */
  async replaceEmailVerification(
    userId: string,
    tokenHash: string,
    expiresAt: Date,
  ): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.verificationToken.deleteMany({
        where: { userId, type: EMAIL_VERIFICATION, usedAt: null },
      }),
      this.prisma.verificationToken.create({
        data: { userId, type: EMAIL_VERIFICATION, tokenHash, expiresAt },
      }),
    ]);
  }

  /**
   * Marks a valid, unused, unexpired token as used and returns its user.
   * The conditional update makes each token single-use, even under races.
   */
  async consumeEmailVerification(tokenHash: string): Promise<string | null> {
    const token = await this.prisma.verificationToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, type: true },
    });
    if (!token || token.type !== EMAIL_VERIFICATION) {
      return null;
    }
    const consumed = await this.prisma.verificationToken.updateMany({
      where: { id: token.id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date() },
    });
    return consumed.count === 1 ? token.userId : null;
  }
}

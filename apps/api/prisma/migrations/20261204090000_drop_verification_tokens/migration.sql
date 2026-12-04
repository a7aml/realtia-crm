-- Password reset by email was dropped by the owner (2026-12-04) and email
-- verification earlier (ADR 0006): the token table was never used.
DROP TABLE "verification_tokens";

DROP TYPE "VerificationTokenType";

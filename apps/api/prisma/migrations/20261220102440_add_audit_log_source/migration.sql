-- CreateEnum
CREATE TYPE "AuditSource" AS ENUM ('USER', 'AI_ASSISTANT');

-- AlterTable
ALTER TABLE "audit_logs" ADD COLUMN     "source" "AuditSource" NOT NULL DEFAULT 'USER';

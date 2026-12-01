import { Injectable, Logger } from '@nestjs/common';
import {
  Prisma,
  ReassignmentJobStatus,
} from '../../generated/prisma/client.js';
import type { AuditContext } from '../../common/auth/request-context.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { ReassignmentEngine } from './reassignment-engine.service.js';
import { ReassignmentRepository } from './reassignment.repository.js';
import {
  addReports,
  type ConflictDecision,
  EMPTY_REPORT,
  type MoveReport,
  type Root,
} from './reassignment.types.js';

/** Roots moved per transaction in a job (each batch is atomic). */
export const JOB_BATCH_ROOTS = 50;

/** The request a job stores (reassignment_jobs.request). */
export interface JobRequest {
  mode: 'SELECTED' | 'ALL_FROM_AGENT';
  toUserId: string;
  fromAgentProfileId: string | null;
  /** Selected mode: the roots and the agent each had when confirmed. */
  roots: Root[];
  decisions: Record<string, ConflictDecision>;
}

export function toJobJson(request: JobRequest): Prisma.InputJsonValue {
  return request as unknown as Prisma.InputJsonValue;
}

function fromJobJson(value: Prisma.JsonValue): JobRequest {
  return value as unknown as JobRequest;
}

function reportOf(value: Prisma.JsonValue | null): MoveReport {
  return value ? (value as unknown as MoveReport) : EMPTY_REPORT;
}

/**
 * Runs a queued reassignment (reassignment.md §3, above 500 records) in
 * batches of roots, each batch in its own transaction. Idempotent: a batch
 * only takes roots still with their original agent, so a retried or
 * repeated run moves nothing twice; progress and the report are saved after
 * every batch.
 */
@Injectable()
export class ReassignmentRunner {
  private readonly logger = new Logger(ReassignmentRunner.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly repository: ReassignmentRepository,
    private readonly engine: ReassignmentEngine,
    private readonly transactions: TransactionRunner,
  ) {}

  async run(jobId: string): Promise<MoveReport> {
    const job = await this.prisma.reassignmentJob.findUnique({
      where: { id: jobId },
    });
    if (!job) throw new Error(`Reassignment job ${jobId} not found`);
    if (job.status === ReassignmentJobStatus.COMPLETED) {
      return reportOf(job.report);
    }
    await this.prisma.reassignmentJob.update({
      where: { id: jobId },
      data: {
        status: ReassignmentJobStatus.RUNNING,
        startedAt: job.startedAt ?? new Date(),
        error: null,
      },
    });
    const request = fromJobJson(job.request);
    const context: AuditContext = {
      actorId: job.requestedById,
      requestId: job.id,
      ipAddress: null,
    };
    const decisions = new Map(Object.entries(request.decisions));
    let report = reportOf(job.report);
    let done = job.doneRoots;
    try {
      const target = await this.engine.target(request.toUserId, this.prisma);
      for (;;) {
        const batch = await this.nextBatch(request);
        if (batch.length === 0) break;
        const moved = await this.transactions.run(async (tx) => {
          await this.repository.lock(
            [...batch.map((root) => root.agentProfileId), target.profileId],
            batch.filter((r) => r.kind === 'client').map((r) => r.id),
            batch.filter((r) => r.kind === 'owner').map((r) => r.id),
            tx,
          );
          const plan = await this.engine.plan(batch, target, new Date(), tx);
          return this.engine.execute(plan, target, decisions, context, tx);
        });
        report = addReports(report, moved);
        done = Math.min(job.totalRoots, done + batch.length);
        await this.prisma.reassignmentJob.update({
          where: { id: jobId },
          data: { doneRoots: done, report: { ...report } },
        });
      }
      // Through the runner: the notifications go out after this commits.
      await this.transactions.run(async (tx) => {
        await this.engine.recordSummary(
          {
            id: job.id,
            mode: request.mode,
            fromAgentProfileIds: request.fromAgentProfileId
              ? [request.fromAgentProfileId]
              : request.roots.map((root) => root.agentProfileId),
            target,
            report,
          },
          context,
          tx,
        );
        await tx.reassignmentJob.update({
          where: { id: jobId },
          data: {
            status: ReassignmentJobStatus.COMPLETED,
            doneRoots: job.totalRoots,
            finishedAt: new Date(),
          },
        });
      });
      this.logger.log({ jobId, ...report }, 'Reassignment completed');
      return report;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      await this.prisma.reassignmentJob.update({
        where: { id: jobId },
        data: {
          status: ReassignmentJobStatus.FAILED,
          error: message.slice(0, 1000),
        },
      });
      throw error;
    }
  }

  /** The next roots still with their original agent. */
  private async nextBatch(request: JobRequest): Promise<Root[]> {
    if (request.mode === 'ALL_FROM_AGENT' && request.fromAgentProfileId) {
      const roots = await this.repository.rootsOfAgent(
        request.fromAgentProfileId,
        this.prisma,
      );
      return roots.slice(0, JOB_BATCH_ROOTS);
    }
    const original = new Map(
      request.roots.map((root) => [root.id, root.agentProfileId]),
    );
    const current = await this.repository.selectedRoots(
      request.roots.filter((r) => r.kind === 'client').map((r) => r.id),
      request.roots.filter((r) => r.kind === 'owner').map((r) => r.id),
      this.prisma,
    );
    return current
      .filter((root) => root.agentProfileId === original.get(root.id))
      .sort((a, b) => (a.id < b.id ? -1 : 1))
      .slice(0, JOB_BATCH_ROOTS);
  }
}

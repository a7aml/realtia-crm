import { randomUUID } from 'node:crypto';
import { InjectQueue } from '@nestjs/bullmq';
import { Injectable } from '@nestjs/common';
import type { Queue } from 'bullmq';
import { Prisma } from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import {
  PIPELINE_QUEUE,
  PipelineJobName,
} from '../../queues/queue.constants.js';
import type {
  ConfirmReassignDto,
  ReassignRequestDto,
} from './dto/reassignment-input.dto.js';
import type {
  ReassignJobDto,
  ReassignPreviewDto,
  ReassignResultDto,
  UnassignedWorkDto,
} from './dto/reassignment-responses.dto.js';
import { ReassignmentEngine } from './reassignment-engine.service.js';
import { reassignErrors } from './reassignment.errors.js';
import { ReassignmentRepository } from './reassignment.repository.js';
import { toJobJson } from './reassignment-runner.service.js';
import {
  type ConflictDecision,
  countsOf,
  type MoveReport,
  type Plan,
  type ReassignTarget,
  type TargetAgent,
  totalOf,
} from './reassignment.types.js';

/** Above this many records a reassignment runs as a queued job (§3). */
export const JOB_THRESHOLD = 500;

/**
 * Reassignment (docs/business/reassignment.md), admins only: preview, then
 * confirm in one transaction, or as a queued job for large moves.
 */
@Injectable()
export class ReassignmentService {
  constructor(
    private readonly engine: ReassignmentEngine,
    private readonly repository: ReassignmentRepository,
    private readonly transactions: TransactionRunner,
    private readonly prisma: PrismaService,
    @InjectQueue(PIPELINE_QUEUE) private readonly queue: Queue,
  ) {}

  /** §3: counts and conflicts, no changes. */
  async preview(input: ReassignRequestDto): Promise<ReassignPreviewDto> {
    const db = this.repository.reader;
    const { target, plan } = await this.planFor(input, db);
    const counts = countsOf(plan);
    const total = totalOf(counts);
    return {
      target: {
        id: target.userId,
        firstName: target.firstName,
        lastName: target.lastName,
      },
      counts,
      total,
      runsAsJob: total > JOB_THRESHOLD,
      conflicts: plan.conflicts.map((conflict) => ({
        ...conflict,
        scheduledAt: conflict.scheduledAt.toISOString(),
        clashesWith: {
          ...conflict.clashesWith,
          scheduledAt: conflict.clashesWith.scheduledAt.toISOString(),
        },
      })),
      snapshot: plan.snapshot,
    };
  }

  /**
   * §3: the data must still match the preview (else REASSIGN_PREVIEW_STALE)
   * and every conflict has a decision. Up to 500 records: one transaction.
   * Above: a job, returned at once.
   */
  async confirm(
    input: ConfirmReassignDto,
    context: RequestContext,
  ): Promise<ReassignResultDto> {
    const decisions = new Map<string, ConflictDecision>(
      input.decisions.map((entry) => [entry.viewingId, entry.decision]),
    );
    const checked = await this.planFor(input, this.repository.reader);
    if (checked.plan.snapshot !== input.snapshot) {
      throw reassignErrors.previewStale();
    }
    this.engine.assertDecisions(checked.plan.conflicts, decisions);
    if (totalOf(countsOf(checked.plan)) > JOB_THRESHOLD) {
      return this.enqueue(input, checked, decisions, context);
    }
    const report = await this.transactions.run(async (tx) => {
      const { target, request, plan } = await this.lockedPlan(input, tx);
      if (plan.snapshot !== input.snapshot) throw reassignErrors.previewStale();
      this.engine.assertDecisions(plan.conflicts, decisions);
      const moved = await this.engine.execute(
        plan,
        target,
        decisions,
        context,
        tx,
      );
      await this.engine.recordSummary(
        {
          id: randomUUID(),
          mode: request.mode,
          fromAgentProfileIds: plan.roots.map((root) => root.agentProfileId),
          target,
          report: moved,
        },
        context,
        tx,
      );
      return moved;
    });
    return { status: 'COMPLETED', jobId: null, report };
  }

  async job(id: string): Promise<ReassignJobDto> {
    const job = await this.prisma.reassignmentJob.findUnique({ where: { id } });
    if (!job) throw reassignErrors.jobNotFound();
    return {
      id: job.id,
      status: job.status,
      totalRoots: job.totalRoots,
      doneRoots: job.doneRoots,
      report: job.report ? (job.report as unknown as MoveReport) : null,
      error: job.error,
      createdAt: job.createdAt.toISOString(),
      finishedAt: job.finishedAt?.toISOString() ?? null,
    };
  }

  /** §4: suspended agents who still own open records. */
  async unassigned(): Promise<UnassignedWorkDto> {
    const rows = await this.repository.unassigned();
    return {
      items: rows.map((row) => ({
        id: row.agentId,
        firstName: row.firstName,
        lastName: row.lastName,
        clients: row.clients,
        owners: row.owners,
        properties: row.properties,
        openDeals: row.openDeals,
      })),
    };
  }

  /** The request in engine terms, the target and the plan, read in `db`. */
  private async planFor(
    input: ReassignRequestDto,
    db: DbClient,
  ): Promise<{ target: TargetAgent; request: ReassignTarget; plan: Plan }> {
    const target = await this.engine.target(input.toAgentId, db);
    const request = await this.requestOf(input, db);
    const roots = await this.engine.roots(request, target, db);
    if (roots.length === 0) throw reassignErrors.nothingToMove();
    return {
      target,
      request,
      plan: await this.engine.plan(roots, target, new Date(), db),
    };
  }

  /** Locks agents and roots, then plans again inside the transaction. */
  private async lockedPlan(input: ReassignRequestDto, tx: DbClient) {
    const first = await this.planFor(input, tx);
    await this.repository.lock(
      [
        ...first.plan.roots.map((root) => root.agentProfileId),
        first.target.profileId,
      ],
      first.plan.clientIds,
      first.plan.ownerIds,
      tx,
    );
    return this.planFor(input, tx);
  }

  private async requestOf(
    input: ReassignRequestDto,
    db: DbClient,
  ): Promise<ReassignTarget> {
    if (input.mode === 'ALL_FROM_AGENT') {
      if (!input.fromAgentId) throw reassignErrors.sourceNotFound();
      return {
        mode: 'ALL_FROM_AGENT',
        fromAgentProfileId: await this.engine.source(input.fromAgentId, db),
      };
    }
    const clientIds = input.clientIds ?? [];
    const ownerIds = input.ownerIds ?? [];
    if (clientIds.length + ownerIds.length === 0) {
      throw reassignErrors.nothingToMove();
    }
    return { mode: 'SELECTED', clientIds, ownerIds };
  }

  /** §3: large moves run in the worker; one active job per source agent. */
  private async enqueue(
    input: ConfirmReassignDto,
    checked: { target: TargetAgent; request: ReassignTarget; plan: Plan },
    decisions: Map<string, ConflictDecision>,
    context: RequestContext,
  ): Promise<ReassignResultDto> {
    const { request, plan, target } = checked;
    const fromAgentProfileId =
      request.mode === 'ALL_FROM_AGENT' ? request.fromAgentProfileId : null;
    let jobId: string;
    try {
      const job = await this.prisma.reassignmentJob.create({
        data: {
          requestedById: context.actorId,
          fromAgentId: fromAgentProfileId,
          toAgentId: target.profileId,
          totalRoots: plan.roots.length,
          request: toJobJson({
            mode: request.mode,
            toUserId: input.toAgentId,
            fromAgentProfileId,
            roots: request.mode === 'SELECTED' ? plan.roots : [],
            decisions: Object.fromEntries(decisions),
          }),
        },
        select: { id: true },
      });
      jobId = job.id;
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw reassignErrors.jobRunning();
      }
      throw error;
    }
    await this.queue.add(
      PipelineJobName.REASSIGN,
      { jobId, meta: { correlationId: context.requestId } },
      { jobId: `${PipelineJobName.REASSIGN}-${jobId}` },
    );
    return { status: 'QUEUED', jobId, report: null };
  }
}

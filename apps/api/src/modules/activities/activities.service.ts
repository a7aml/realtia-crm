import { ForbiddenException, Injectable } from '@nestjs/common';
import type { ActivityType } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import {
  type LinkedRecord,
  LinkedRecords,
  type RecordType,
} from '../access/linked-records.js';
import { AuditService } from '../audit/audit.service.js';
import { activityErrors } from './activities.errors.js';
import { activitiesPolicy, type ActivityViewer } from './activities.policy.js';
import {
  type ActivityFields,
  ActivitiesRepository,
} from './activities.repository.js';
import { type ActivityRow, CLOCK_SKEW_MS } from './activities.types.js';
import type {
  ActivityDto,
  ActivityPageDto,
  CreateActivityDto,
  DeleteActivityDto,
  ListActivitiesQueryDto,
  UpdateActivityDto,
} from './dto/activity.dto.js';

const ENTITY = 'Activity';

const nameOf = (first: string, last: string) =>
  [first, last].filter(Boolean).join(' ');

/** What the audit log keeps of an activity: never its body (§4). */
const snapshot = (activity: {
  type: ActivityType;
  subject: string | null;
  occurredAt: Date;
  recordType: RecordType | null;
  recordId: string | null;
}) => ({
  type: activity.type,
  subject: activity.subject,
  occurredAt: activity.occurredAt.toISOString(),
  recordType: activity.recordType,
  recordId: activity.recordId,
});

/** The activity log (docs/business/activities.md). */
@Injectable()
export class ActivitiesService {
  constructor(
    private readonly activities: ActivitiesRepository,
    private readonly access: AccessService,
    private readonly records: LinkedRecords,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
  ) {}

  /** §3: a record's activities, newest first (a deal adds its client's). */
  async list(
    user: AuthUser,
    query: ListActivitiesQueryDto,
  ): Promise<ActivityPageDto> {
    const viewer = await this.viewerOf(user);
    const record = await this.visibleRecord(
      viewer,
      query.recordType,
      query.recordId,
    );
    const dealClient =
      record.type === 'DEAL'
        ? await this.activities.dealClientWindow(record.id)
        : null;
    const { rows, total } = await this.activities.list(
      { type: record.type, id: record.id },
      dealClient,
      query.type ?? null,
      { page: query.page, pageSize: query.pageSize },
    );
    const now = new Date();
    return {
      items: rows.map((row) =>
        this.toDto(viewer, row, now, record.type === 'DEAL'),
      ),
      page: query.page,
      pageSize: query.pageSize,
      total,
      canLog: activitiesPolicy.canLog(viewer, record),
    };
  }

  /** §1–2: logged by an agent on a record they own; never in the future. */
  async create(
    user: AuthUser,
    input: CreateActivityDto,
    context: RequestContext,
  ): Promise<ActivityDto> {
    const viewer = await this.viewerOf(user);
    const record = await this.visibleRecord(
      viewer,
      input.record.type,
      input.record.id,
    );
    if (!activitiesPolicy.canLog(viewer, record)) {
      throw new ForbiddenException();
    }
    const now = new Date();
    const fields: ActivityFields = {
      type: input.type,
      subject: input.subject ?? null,
      body: input.body ?? null,
      occurredAt: input.occurredAt ? new Date(input.occurredAt) : now,
    };
    this.assertValid(fields, now);
    const id = await this.transactions.run(async (tx) => {
      // The record may have moved or gone since it was read.
      const locked = await this.records.lock(record.type, record.id, tx);
      if (!locked || !activitiesPolicy.canLog(viewer, locked)) {
        throw activityErrors.recordNotFound();
      }
      const activityId = await this.activities.create(
        fields,
        record,
        user.id,
        tx,
      );
      await this.audit.record(
        context,
        {
          action: 'activity.created',
          entityType: ENTITY,
          entityId: activityId,
          after: snapshot({
            ...fields,
            recordType: record.type,
            recordId: record.id,
          }),
        },
        tx,
      );
      return activityId;
    });
    return this.toDto(viewer, await this.mustFind(id), new Date(), false);
  }

  /** Decisions: its author, within 24 hours of logging it. */
  async update(
    user: AuthUser,
    id: string,
    input: UpdateActivityDto,
    context: RequestContext,
  ): Promise<ActivityDto> {
    const { viewer, activity } = await this.visibleActivity(user, id);
    this.assertAuthorInWindow(viewer, activity);
    const changes: Partial<ActivityFields> = {};
    if (input.type !== undefined) changes.type = input.type;
    if (input.subject !== undefined) changes.subject = input.subject;
    if (input.body !== undefined) changes.body = input.body;
    if (input.occurredAt !== undefined) {
      changes.occurredAt = new Date(input.occurredAt);
    }
    const after = { ...activity, ...changes };
    this.assertValid(after, new Date());
    if (Object.keys(changes).length > 0) {
      await this.transactions.run(async (tx) => {
        const locked = await this.activities.lock(id, tx);
        if (!locked) throw activityErrors.notFound();
        this.assertAuthorInWindow(viewer, locked);
        await this.activities.update(id, changes, tx);
        await this.audit.record(
          context,
          {
            action: 'activity.updated',
            entityType: ENTITY,
            entityId: id,
            before: snapshot(activity),
            after: snapshot(after),
          },
          tx,
        );
      });
    }
    return this.toDto(viewer, await this.mustFind(id), new Date(), false);
  }

  /** Its author within 24 hours; an admin at any time, with a reason. */
  async remove(
    user: AuthUser,
    id: string,
    input: DeleteActivityDto,
    context: RequestContext,
  ): Promise<void> {
    const { viewer, activity } = await this.visibleActivity(user, id);
    const isAdmin = viewer.scope.kind === 'agency';
    if (isAdmin && !input.reason) throw activityErrors.reasonRequired();
    if (!isAdmin) this.assertAuthorInWindow(viewer, activity);
    await this.transactions.run(async (tx) => {
      const locked = await this.activities.lock(id, tx);
      if (!locked) throw activityErrors.notFound();
      if (!isAdmin) this.assertAuthorInWindow(viewer, locked);
      await this.activities.delete(id, tx);
      await this.audit.record(
        context,
        {
          action: 'activity.deleted',
          entityType: ENTITY,
          entityId: id,
          before: snapshot(activity),
          after: isAdmin ? { reason: input.reason ?? null } : null,
        },
        tx,
      );
    });
  }

  private async viewerOf(user: AuthUser): Promise<ActivityViewer> {
    return { userId: user.id, scope: await this.access.scopeFor(user) };
  }

  /** §2: a live record the viewer owns (admins: any), or 404. */
  private async visibleRecord(
    viewer: ActivityViewer,
    type: RecordType,
    id: string,
  ): Promise<LinkedRecord> {
    const record = await this.records.find(type, id);
    if (!record || !activitiesPolicy.canSee(viewer, record)) {
      throw activityErrors.recordNotFound();
    }
    return record;
  }

  /** An activity on a record the viewer can see, or 404. */
  private async visibleActivity(
    user: AuthUser,
    id: string,
  ): Promise<{ viewer: ActivityViewer; activity: ActivityRow }> {
    const viewer = await this.viewerOf(user);
    const activity = await this.activities.findById(id);
    if (!activity?.recordType || !activity.recordId) {
      throw activityErrors.notFound();
    }
    const record = await this.records.find(
      activity.recordType,
      activity.recordId,
    );
    if (!record || !activitiesPolicy.canSee(viewer, record)) {
      throw activityErrors.notFound();
    }
    return { viewer, activity };
  }

  /** Someone else's activity is 403; the author's after 24 hours is 409. */
  private assertAuthorInWindow(
    viewer: ActivityViewer,
    activity: Pick<ActivityRow, 'createdById' | 'createdAt'>,
  ): void {
    if (
      viewer.scope.kind !== 'agent' ||
      activity.createdById !== viewer.userId
    ) {
      throw new ForbiddenException();
    }
    if (!activitiesPolicy.isAuthorInWindow(viewer, activity, new Date())) {
      throw activityErrors.editWindowClosed();
    }
  }

  /** §1: it already happened, and a Note says something. */
  private assertValid(
    fields: Pick<ActivityFields, 'type' | 'body' | 'occurredAt'>,
    now: Date,
  ): void {
    if (fields.occurredAt.getTime() > now.getTime() + CLOCK_SKEW_MS) {
      throw activityErrors.inFuture();
    }
    if (activitiesPolicy.needsBody(fields.type) && !fields.body) {
      throw activityErrors.bodyRequired();
    }
  }

  private async mustFind(id: string): Promise<ActivityRow> {
    const activity = await this.activities.findById(id);
    if (!activity) throw activityErrors.notFound();
    return activity;
  }

  private toDto(
    viewer: ActivityViewer,
    row: ActivityRow,
    now: Date,
    onDealPage: boolean,
  ): ActivityDto {
    const canDelete = activitiesPolicy.canDelete(viewer, row, now);
    return {
      id: row.id,
      type: row.type,
      subject: row.subject,
      body: row.body,
      occurredAt: row.occurredAt.toISOString(),
      createdAt: row.createdAt.toISOString(),
      loggedBy: {
        id: row.createdById,
        name: nameOf(row.authorFirstName, row.authorLastName),
      },
      record:
        row.recordType && row.recordId
          ? { type: row.recordType, id: row.recordId }
          : null,
      fromClient: onDealPage && row.recordType === 'CLIENT',
      canEdit: activitiesPolicy.canEdit(viewer, row, now),
      canDelete,
      needsReason: canDelete && viewer.scope.kind === 'agency',
      editableUntil: activitiesPolicy.editableUntil(row).toISOString(),
    };
  }
}

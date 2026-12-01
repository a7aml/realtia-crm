import { ForbiddenException, Injectable } from '@nestjs/common';
import {
  TaskPriority,
  type TaskStatus,
} from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { todayRange } from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import {
  LinkedRecords,
  recordAccess,
  type RecordType,
} from '../access/linked-records.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  ChangeTaskStatusDto,
  CreateTaskDto,
  ListTasksQueryDto,
  TaskDto,
  TaskPageDto,
  TaskRecordDto,
  UpdateTaskDto,
} from './dto/task.dto.js';
import { taskStatusMachine } from './task-status.machine.js';
import { taskErrors } from './tasks.errors.js';
import { tasksPolicy, type TaskViewer } from './tasks.policy.js';
import { type TaskFields, TasksRepository } from './tasks.repository.js';
import {
  DONE_VISIBLE_DAYS,
  type TaskClock,
  type TaskFilter,
  type TaskRow,
} from './tasks.types.js';

const ENTITY = 'Task';
const DAY_MS = 86_400_000;

const nameOf = (first: string, last: string) =>
  [first, last].filter(Boolean).join(' ');

/** What the audit log keeps of a task (never the description). */
const snapshot = (task: {
  title: string;
  dueAt: Date | null;
  priority: TaskPriority;
  status?: TaskStatus;
  record: { type: RecordType; id: string } | null;
}) => ({
  title: task.title,
  dueAt: task.dueAt?.toISOString() ?? null,
  priority: task.priority,
  ...(task.status ? { status: task.status } : {}),
  recordType: task.record?.type ?? null,
  recordId: task.record?.id ?? null,
});

const recordOf = (row: TaskRow) =>
  row.recordType && row.recordId
    ? { type: row.recordType, id: row.recordId }
    : null;

/** Tasks (docs/business/tasks.md). Agents write; admins read on records. */
@Injectable()
export class TasksService {
  constructor(
    private readonly tasks: TasksRepository,
    private readonly access: AccessService,
    private readonly records: LinkedRecords,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly config: AppConfigService,
  ) {}

  /** §4: a group of the tasks page, or one record's tasks. */
  async list(user: AuthUser, query: ListTasksQueryDto): Promise<TaskPageDto> {
    const viewer = await this.viewerOf(user);
    let record: TaskFilter['record'] = null;
    let canAdd: boolean | null = null;
    if (query.recordId && query.recordType) {
      record = { type: query.recordType, id: query.recordId };
      canAdd = await this.readableRecord(viewer, record);
    } else if (viewer.scope.kind === 'agency') {
      // Decisions: no admin tasks page; admins read tasks on record pages.
      throw new ForbiddenException();
    }
    const clock = this.clock();
    const filter: TaskFilter = {
      record,
      view: record ? null : (query.view ?? null),
      includeClosed: query.includeClosed,
      status: query.status ?? null,
      priority: query.priority ?? null,
      recordType: record ? null : (query.recordType ?? null),
      search: query.search || null,
    };
    const { rows, total } = await this.tasks.list(filter, viewer, clock, {
      page: query.page,
      pageSize: query.pageSize,
    });
    return {
      items: rows.map((row) => this.toDto(viewer, row, clock.now)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      canAdd,
    };
  }

  /** §1, §3: a task for the agent themselves, linked to a record they own. */
  async create(
    user: AuthUser,
    input: CreateTaskDto,
    context: RequestContext,
  ): Promise<TaskDto> {
    const viewer = await this.viewerOf(user);
    if (input.record) await this.assertLinkable(viewer, input.record);
    const fields: TaskFields = {
      title: input.title,
      description: input.description ?? null,
      dueAt: input.dueAt ? new Date(input.dueAt) : null,
      priority: input.priority ?? TaskPriority.MEDIUM,
      record: input.record ? { ...input.record } : null,
    };
    const id = await this.transactions.run(async (tx) => {
      if (fields.record) await this.lockOwnRecord(viewer, fields.record, tx);
      const taskId = await this.tasks.create(
        fields,
        { assignedToId: user.id, createdById: user.id },
        tx,
      );
      await this.audit.record(
        context,
        {
          action: 'task.created',
          entityType: ENTITY,
          entityId: taskId,
          after: snapshot(fields),
        },
        tx,
      );
      return taskId;
    });
    return this.toDto(viewer, await this.mustFind(id), new Date());
  }

  /** §3: the assignee or the creator edits; only what is sent changes. */
  async update(
    user: AuthUser,
    id: string,
    input: UpdateTaskDto,
    context: RequestContext,
  ): Promise<TaskDto> {
    const { viewer, task } = await this.editable(user, id);
    if (input.record) await this.assertLinkable(viewer, input.record);
    const changes: Partial<TaskFields> = {};
    if (input.title !== undefined) changes.title = input.title;
    if (input.description !== undefined) {
      changes.description = input.description;
    }
    if (input.dueAt !== undefined) {
      changes.dueAt = input.dueAt === null ? null : new Date(input.dueAt);
    }
    if (input.priority !== undefined) changes.priority = input.priority;
    if (input.record !== undefined) {
      changes.record = input.record ? { ...input.record } : null;
    }
    if (Object.keys(changes).length > 0) {
      await this.transactions.run(async (tx) => {
        if (!(await this.tasks.lock(id, tx))) throw taskErrors.notFound();
        if (changes.record) {
          await this.lockOwnRecord(viewer, changes.record, tx);
        }
        await this.tasks.update(id, changes, tx);
        const before = { ...task, record: recordOf(task) };
        await this.audit.record(
          context,
          {
            action: 'task.updated',
            entityType: ENTITY,
            entityId: id,
            before: snapshot(before),
            after: snapshot({ ...before, ...changes }),
          },
          tx,
        );
      });
    }
    return this.toDto(viewer, await this.mustFind(id), new Date());
  }

  /** §2: the status moves; done records when, reopening clears it. */
  async changeStatus(
    user: AuthUser,
    id: string,
    input: ChangeTaskStatusDto,
    context: RequestContext,
  ): Promise<TaskDto> {
    const { viewer } = await this.editable(user, id);
    await this.transactions.run(async (tx) => {
      const locked = await this.tasks.lock(id, tx);
      if (!locked) throw taskErrors.notFound();
      if (!taskStatusMachine.canMove(locked.status, input.status)) {
        throw taskErrors.invalidStatusTransition();
      }
      await this.tasks.setStatus(
        id,
        input.status,
        taskStatusMachine.completedAt(input.status, new Date()),
        tx,
      );
      await this.audit.record(
        context,
        {
          action: 'task.status_changed',
          entityType: ENTITY,
          entityId: id,
          before: { status: locked.status },
          after: { status: input.status },
        },
        tx,
      );
    });
    return this.toDto(viewer, await this.mustFind(id), new Date());
  }

  /** Decisions: the creator deletes for good; others cancel instead. */
  async remove(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<void> {
    const { viewer, task } = await this.editable(user, id);
    if (!tasksPolicy.canDelete(viewer, task)) throw new ForbiddenException();
    await this.transactions.run(async (tx) => {
      if (!(await this.tasks.lock(id, tx))) throw taskErrors.notFound();
      await this.tasks.delete(id, tx);
      await this.audit.record(
        context,
        {
          action: 'task.deleted',
          entityType: ENTITY,
          entityId: id,
          before: snapshot({ ...task, record: recordOf(task) }),
        },
        tx,
      );
    });
  }

  private async viewerOf(user: AuthUser): Promise<TaskViewer> {
    return { userId: user.id, scope: await this.access.scopeFor(user) };
  }

  private clock(): TaskClock {
    const now = new Date();
    const today = todayRange(now, this.config.agency.timeZone);
    return {
      now,
      todayStart: today.start,
      todayEnd: today.end,
      doneSince: new Date(now.getTime() - DONE_VISIBLE_DAYS * DAY_MS),
    };
  }

  /** 404 unless the viewer reads the record; returns whether they may add. */
  private async readableRecord(
    viewer: TaskViewer,
    ref: { type: RecordType; id: string },
  ): Promise<boolean> {
    const record = await this.records.find(ref.type, ref.id);
    if (
      !record ||
      record.deleted ||
      !recordAccess.reads(viewer.scope, record)
    ) {
      throw taskErrors.recordNotFound();
    }
    return tasksPolicy.canLink(viewer, record);
  }

  /** §3: a record the agent can read but does not own answers 403. */
  private async assertLinkable(
    viewer: TaskViewer,
    ref: TaskRecordDto,
  ): Promise<void> {
    if (!(await this.readableRecord(viewer, ref))) {
      throw new ForbiddenException();
    }
  }

  /** Re-checked under lock: the record may have moved or gone meanwhile. */
  private async lockOwnRecord(
    viewer: TaskViewer,
    ref: { type: RecordType; id: string },
    tx: DbClient,
  ): Promise<void> {
    const record = await this.records.lock(ref.type, ref.id, tx);
    if (!record || record.deleted || !tasksPolicy.canLink(viewer, record)) {
      throw taskErrors.recordNotFound();
    }
  }

  /** A task the agent may change, or 404 (never revealing others'). */
  private async editable(
    user: AuthUser,
    id: string,
  ): Promise<{ viewer: TaskViewer; task: TaskRow }> {
    const viewer = await this.viewerOf(user);
    const task = await this.tasks.findById(id);
    if (!task || !tasksPolicy.canEdit(viewer, task)) {
      throw taskErrors.notFound();
    }
    return { viewer, task };
  }

  private async mustFind(id: string): Promise<TaskRow> {
    const task = await this.tasks.findById(id);
    if (!task) throw taskErrors.notFound();
    return task;
  }

  private toDto(viewer: TaskViewer, row: TaskRow, now: Date): TaskDto {
    const canEdit = tasksPolicy.canEdit(viewer, row);
    const isOpen = taskStatusMachine.isOpen(row.status);
    return {
      id: row.id,
      title: row.title,
      description: row.description,
      dueAt: row.dueAt?.toISOString() ?? null,
      status: row.status,
      priority: row.priority,
      completedAt: row.completedAt?.toISOString() ?? null,
      createdAt: row.createdAt.toISOString(),
      assignedTo: {
        id: row.assignedToId,
        name: nameOf(row.assigneeFirstName, row.assigneeLastName),
      },
      createdBy: {
        id: row.createdById,
        name: nameOf(row.creatorFirstName, row.creatorLastName),
      },
      record:
        row.recordType && row.recordId
          ? {
              type: row.recordType,
              id: row.recordId,
              label: row.recordLabel ?? '',
              canOpen: tasksPolicy.canOpenRecord(viewer, row),
            }
          : null,
      isOverdue:
        isOpen && row.dueAt !== null && row.dueAt.getTime() < now.getTime(),
      canEdit,
      canDelete: tasksPolicy.canDelete(viewer, row),
      nextStatuses: canEdit ? [...taskStatusMachine.next(row.status)] : [],
    };
  }
}

import type { Queue } from 'bullmq';
import {
  NotificationType,
  UserRole,
  UserStatus,
} from '../../generated/prisma/client.js';
import type { DbClient } from '../../prisma/transaction-runner.js';
import {
  type BuildCopyJobData,
  PrivacyJobName,
} from '../../queues/queue.constants.js';
import type { NotificationsService } from '../notifications/notifications.service.js';

/** pdpa.md §5: every active admin (the agency's data protection contact). */
export async function notifyAdmins(
  notifications: NotificationsService,
  db: DbClient,
  actorId: string | null,
  note: { title: string; link: string; dedupeKey: string },
): Promise<void> {
  const admins = await db.user.findMany({
    where: { role: UserRole.ADMIN, status: UserStatus.ACTIVE, deletedAt: null },
    select: { id: true },
  });
  for (const admin of admins) {
    await notifications.notify(db, {
      userId: admin.id,
      actorId,
      type: NotificationType.SYSTEM,
      title: note.title,
      link: note.link,
      dedupeKey: note.dedupeKey,
    });
  }
}

/** Queues the access copy; the job id makes a second add a no-op. */
export async function enqueueCopy(
  queue: Queue,
  requestId: string,
  correlationId: string | null,
): Promise<void> {
  const data: BuildCopyJobData = { requestId, meta: { correlationId } };
  await queue.add(PrivacyJobName.BUILD_COPY, data, {
    jobId: `${PrivacyJobName.BUILD_COPY}-${requestId}`,
  });
}

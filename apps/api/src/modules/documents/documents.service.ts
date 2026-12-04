import { ForbiddenException, Injectable, Logger } from '@nestjs/common';
import {
  type DocumentType,
  NotificationType,
} from '../../generated/prisma/client.js';
import { NotificationsService } from '../notifications/notifications.service.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import {
  DOCUMENT_FORMATS,
  DOCUMENT_URL_TTL_SECONDS,
  type DocumentFormat,
} from '../../common/storage/storage.constants.js';
import { StorageService } from '../../common/storage/storage.service.js';
import { assertRecordDocument } from '../../common/storage/uploaded-document.check.js';
import { startOfLocalDay } from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import {
  type DbClient,
  TransactionRunner,
} from '../../prisma/transaction-runner.js';
import { AccessService } from '../access/access.service.js';
import { LinkedRecords } from '../access/linked-records.js';
import { AuditService } from '../audit/audit.service.js';
import type {
  DocumentDto,
  DocumentLinkDto,
  DocumentPageDto,
  ListDocumentsQueryDto,
  UpdateDocumentDto,
  UploadDocumentDto,
} from './dto/document.dto.js';
import { documentErrors } from './documents.errors.js';
import { documentsPolicy, type Viewer } from './documents.policy.js';
import { DocumentsRepository } from './documents.repository.js';
import {
  type DocumentFilter,
  type DocumentRow,
  MAX_DOCUMENTS_PER_RECORD,
  MAX_FILE_NAME_LENGTH,
  type RecordType,
} from './documents.types.js';

/** A document as its client sees it in the portal (client-portal.md §2). */
export interface ClientDocumentDto {
  id: string;
  type: DocumentType;
  fileName: string;
  format: DocumentFormat;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: string;
  /** Uploaded by the client themselves. */
  byYou: boolean;
  /** A signed contract of one of their deals. */
  contractFile: boolean;
  /** For a contract: the deal's property. */
  about: string | null;
}

const ENTITY = 'Document';

function toClientDto(row: DocumentRow, clientId: string): ClientDocumentDto {
  return {
    id: row.id,
    type: row.type,
    fileName: row.fileName,
    format: formatOf(row.storageKey),
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
    uploadedBy: nameOf(row.uploaderFirstName, row.uploaderLastName),
    byYou:
      row.recordType === 'CLIENT' &&
      row.recordId === clientId &&
      row.uploaderIsClient,
    contractFile: row.contractFile,
    about: row.contractFile ? row.recordLabel : null,
  };
}

/** A document as its owner sees it in the portal (owner-portal.md §2). */
export interface OwnerDocumentDto {
  id: string;
  type: DocumentType;
  fileName: string;
  format: DocumentFormat;
  sizeBytes: number;
  createdAt: string;
  uploadedBy: string;
  /** Uploaded by the owner themselves. */
  byYou: boolean;
  /** A signed contract of a deal on one of their properties. */
  contractFile: boolean;
  /** The property it is on (or the contract's property); null: their record. */
  propertyId: string | null;
  propertyTitle: string | null;
}

export function toOwnerDto(
  row: DocumentRow,
  ownerUserId: string,
): OwnerDocumentDto {
  return {
    id: row.id,
    type: row.type,
    fileName: row.fileName,
    format: formatOf(row.storageKey),
    sizeBytes: row.sizeBytes,
    createdAt: row.createdAt.toISOString(),
    uploadedBy: nameOf(row.uploaderFirstName, row.uploaderLastName),
    byYou: row.uploadedById === ownerUserId,
    contractFile: row.contractFile,
    propertyId: row.recordType === 'PROPERTY' ? row.recordId : null,
    // Never the deal's label: it names the buyer or tenant (§1).
    propertyTitle: row.recordType === 'OWNER' ? null : row.propertyTitle,
  };
}

export interface UploadedFile {
  buffer: Buffer;
  size: number;
  originalname: string;
}

const MIME_TYPES: Record<DocumentFormat, string> = {
  pdf: 'application/pdf',
  jpg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
};

/** The format a stored key ends with (keys keep the real extension). */
function formatOf(storageKey: string): DocumentFormat {
  const extension = storageKey.split('.').pop()?.toLowerCase();
  return DOCUMENT_FORMATS.find((format) => format === extension) ?? 'pdf';
}

/**
 * A safe display name ending in the file's real extension (§1: the stored
 * name is random; this one is for display only). "passport.pdf" stays as
 * it is; "passport" becomes "passport.pdf".
 */
export function displayName(input: string, format: DocumentFormat): string {
  const extension = `.${format === 'jpg' ? 'jpg' : format}`;
  let base = input.replace(/[^\p{L}\p{N} _.()-]/gu, '_').trim();
  const lower = base.toLowerCase();
  if (
    lower.endsWith(extension) ||
    (format === 'jpg' && lower.endsWith('.jpeg'))
  ) {
    base = base.slice(0, base.lastIndexOf('.'));
  }
  base = base.slice(0, MAX_FILE_NAME_LENGTH - extension.length).trim();
  return `${base || 'document'}${extension}`;
}

const nameOf = (first: string | null, last: string | null) =>
  [first, last].filter(Boolean).join(' ');

const snapshot = (doc: Pick<DocumentRow, 'fileName' | 'type'>) => ({
  fileName: doc.fileName,
  type: doc.type,
});

/** Files attached to records (docs/business/documents.md). */
@Injectable()
export class DocumentsService {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly documents: DocumentsRepository,
    private readonly access: AccessService,
    private readonly records: LinkedRecords,
    private readonly storage: StorageService,
    private readonly audit: AuditService,
    private readonly transactions: TransactionRunner,
    private readonly config: AppConfigService,
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  /** §3: one record's documents, or the documents pages. */
  async list(
    user: AuthUser,
    query: ListDocumentsQueryDto,
  ): Promise<DocumentPageDto> {
    const viewer = await this.viewerOf(user);
    if (query.deleted && viewer.scope.kind !== 'agency') {
      throw new ForbiddenException();
    }
    let canUpload: boolean | null = null;
    let record: DocumentFilter['record'] = null;
    if (query.recordId && query.recordType) {
      record = { type: query.recordType, id: query.recordId };
      canUpload = await this.readableRecord(viewer, record.type, record.id);
    }
    const filter: DocumentFilter = {
      record,
      type: query.type ?? null,
      recordType: record ? null : (query.recordType ?? null),
      agentUserId:
        viewer.scope.kind === 'agency' ? (query.agentId ?? null) : null,
      uploadedById: query.uploadedById ?? null,
      start: query.from ? this.dayStart(query.from, 0) : null,
      end: query.to ? this.dayStart(query.to, 1) : null,
      search: query.search || null,
      deleted: query.deleted,
    };
    const { rows, total } = await this.documents.list(filter, viewer.scope, {
      page: query.page,
      pageSize: query.pageSize,
    });
    const now = new Date();
    return {
      items: rows.map((row) => this.toDto(viewer, row, now)),
      page: query.page,
      pageSize: query.pageSize,
      total,
      canUpload,
    };
  }

  async uploaders(user: AuthUser): Promise<{ id: string; name: string }[]> {
    const viewer = await this.viewerOf(user);
    const rows = await this.documents.uploaders(viewer.scope);
    return rows.map((row) => ({
      id: row.id,
      name: nameOf(row.firstName, row.lastName),
    }));
  }

  /**
   * §1–2: the file is checked from its bytes, stored privately under a
   * random name, then saved in one transaction with the record locked (so
   * the 50-file limit holds). If the save fails, the file is removed.
   */
  async upload(
    user: AuthUser,
    input: UploadDocumentDto,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<DocumentDto> {
    if (!file) throw documentErrors.fileMissing();
    const format = assertRecordDocument(file);
    const viewer = await this.viewerOf(user);
    const canUpload = await this.readableRecord(
      viewer,
      input.recordType,
      input.recordId,
    );
    if (!canUpload) throw new ForbiddenException();
    const id = await this.store(input, file, format, context);
    return this.toDto(viewer, await this.mustFind(id), new Date());
  }

  // ── The client portal (client-portal.md §2–3) ──────────────────────

  /**
   * A client's documents: everything on their own record (all types, they
   * are theirs) and the signed contracts of their deals; never documents
   * on properties or owners.
   */
  async listForClient(clientId: string): Promise<ClientDocumentDto[]> {
    const rows = await this.documents.forClient(clientId);
    return rows.map((row) => toClientDto(row, clientId));
  }

  /** A 5-minute link to one of the client's documents. */
  async downloadForClient(
    clientId: string,
    id: string,
    context: RequestContext,
  ): Promise<DocumentLinkDto> {
    const rows = await this.documents.forClient(clientId);
    const doc = rows.find((row) => row.id === id);
    if (!doc) throw documentErrors.notFound();
    return this.linkFor(doc, context);
  }

  /**
   * The client uploads to their own record: Identity, Financial or Other,
   * same file rules (client-portal.md §3); their agent is told.
   */
  async uploadForClient(
    clientId: string,
    type: DocumentType,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<ClientDocumentDto> {
    if (!file) throw documentErrors.fileMissing();
    const format = assertRecordDocument(file);
    const id = await this.store(
      { type, recordType: 'CLIENT', recordId: clientId },
      file,
      format,
      context,
      async (fileName, tx) => {
        const [client] = await tx.$queryRaw<
          { name: string; agentUserId: string | null }[]
        >`
          SELECT c."firstName" || ' ' || c."lastName" AS name, a."userId" AS "agentUserId"
          FROM clients c LEFT JOIN agent_profiles a ON a.id = c."assignedAgentId"
          WHERE c.id = ${clientId}::uuid`;
        if (client?.agentUserId) {
          await this.notifications.notify(tx, {
            userId: client.agentUserId,
            actorId: context.actorId,
            type: NotificationType.SYSTEM,
            title: `${client.name} uploaded ${fileName}`,
            link: `/clients/${clientId}`,
          });
        }
      },
    );
    return toClientDto(await this.mustFind(id), clientId);
  }

  async listForOwner(
    ownerId: string,
    ownerUserId: string,
  ): Promise<OwnerDocumentDto[]> {
    const rows = await this.documents.forOwner(ownerId);
    return rows.map((row) => toOwnerDto(row, ownerUserId));
  }

  /** A 5-minute link to one of the owner's documents. */
  async downloadForOwner(
    ownerId: string,
    id: string,
    context: RequestContext,
  ): Promise<DocumentLinkDto> {
    const rows = await this.documents.forOwner(ownerId);
    const doc = rows.find((row) => row.id === id);
    if (!doc) throw documentErrors.notFound();
    return this.linkFor(doc, context);
  }

  /**
   * owner-portal.md §3: the owner uploads to their own record or to one of
   * their properties (the caller checks it is theirs); the record's agent
   * is told.
   */
  async uploadForOwner(
    owner: { id: string; userId: string; name: string },
    target: { recordType: 'OWNER' | 'PROPERTY'; recordId: string },
    type: DocumentType,
    file: UploadedFile | undefined,
    context: RequestContext,
  ): Promise<OwnerDocumentDto> {
    if (!file) throw documentErrors.fileMissing();
    const format = assertRecordDocument(file);
    const id = await this.store(
      { type, ...target },
      file,
      format,
      context,
      async (fileName, tx) => {
        const [agent] =
          target.recordType === 'OWNER'
            ? await tx.$queryRaw<{ userId: string }[]>`
                SELECT a."userId" FROM owners o
                JOIN agent_profiles a ON a.id = o."assignedAgentId"
                WHERE o.id = ${target.recordId}::uuid`
            : await tx.$queryRaw<{ userId: string }[]>`
                SELECT a."userId" FROM properties p
                JOIN agent_profiles a ON a.id = p."agentId"
                WHERE p.id = ${target.recordId}::uuid`;
        if (agent) {
          await this.notifications.notify(tx, {
            userId: agent.userId,
            actorId: context.actorId,
            type: NotificationType.SYSTEM,
            title: `${owner.name} uploaded ${fileName}`,
            link:
              target.recordType === 'OWNER'
                ? `/owners/${target.recordId}`
                : `/properties/${target.recordId}`,
          });
        }
      },
    );
    return toOwnerDto(await this.mustFind(id), owner.userId);
  }

  /**
   * §1: stores the file privately, then saves it in one transaction with
   * the record locked (the 50-file limit holds). If the save fails, the
   * stored file is removed.
   */
  private async store(
    input: { type: DocumentType; recordType: RecordType; recordId: string },
    file: UploadedFile,
    format: DocumentFormat,
    context: RequestContext,
    afterSave?: (fileName: string, tx: DbClient) => Promise<void>,
  ): Promise<string> {
    const live = await this.documents.countLive(
      input.recordType,
      input.recordId,
      this.prisma,
    );
    if (live >= MAX_DOCUMENTS_PER_RECORD) throw documentErrors.limitReached();

    const stored = await this.storage.uploadPrivateDocument(
      `documents/${input.recordType.toLowerCase()}/${input.recordId}`,
      file.buffer,
      format,
    );
    try {
      return await this.transactions.run(async (tx) => {
        await this.lockLiveRecord(input.recordType, input.recordId, tx);
        const count = await this.documents.countLive(
          input.recordType,
          input.recordId,
          tx,
        );
        if (count >= MAX_DOCUMENTS_PER_RECORD) {
          throw documentErrors.limitReached();
        }
        const fileName = displayName(file.originalname, format);
        const documentId = await this.documents.create(
          {
            type: input.type,
            fileName,
            mimeType: MIME_TYPES[format],
            sizeBytes: stored.bytes,
            storageKey: stored.storageKey,
            uploadedById: context.actorId,
            record: { type: input.recordType, id: input.recordId },
          },
          tx,
        );
        await this.audit.record(
          context,
          {
            action: 'document.uploaded',
            entityType: ENTITY,
            entityId: documentId,
            after: {
              fileName,
              type: input.type,
              recordType: input.recordType,
              recordId: input.recordId,
              sizeBytes: stored.bytes,
            },
          },
          tx,
        );
        if (afterSave) await afterSave(fileName, tx);
        return documentId;
      });
    } catch (error) {
      await this.forget(stored.storageKey);
      throw error;
    }
  }

  /** §1, §5: a 5-minute link; sensitive downloads are audited. */
  async download(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<DocumentLinkDto> {
    const { doc } = await this.visibleLive(user, id);
    return this.linkFor(doc, context);
  }

  /** The 5-minute link; sensitive and contract downloads are audited. */
  private async linkFor(
    doc: DocumentRow,
    context: RequestContext,
  ): Promise<DocumentLinkDto> {
    const url = this.storage.privateDocumentUrl(
      doc.storageKey,
      DOCUMENT_URL_TTL_SECONDS,
    );
    if (documentsPolicy.auditsDownload(doc)) {
      await this.audit.record(context, {
        action: 'document.downloaded',
        entityType: ENTITY,
        entityId: doc.id,
        after: {
          type: doc.type,
          recordType: doc.recordType,
          recordId: doc.recordId,
        },
      });
    }
    return {
      url,
      expiresAt: new Date(
        Date.now() + DOCUMENT_URL_TTL_SECONDS * 1000,
      ).toISOString(),
    };
  }

  /** §2: rename (the extension stays) and change type. */
  async update(
    user: AuthUser,
    id: string,
    input: UpdateDocumentDto,
    context: RequestContext,
  ): Promise<DocumentDto> {
    const { viewer, doc } = await this.visibleLive(user, id);
    if (!documentsPolicy.canEdit(viewer, doc)) throw new ForbiddenException();
    const changes: { fileName?: string; type?: DocumentType } = {};
    if (input.fileName !== undefined) {
      const fileName = displayName(input.fileName, formatOf(doc.storageKey));
      if (fileName !== doc.fileName) changes.fileName = fileName;
    }
    if (input.type !== undefined && input.type !== doc.type) {
      changes.type = input.type;
    }
    if (Object.keys(changes).length > 0) {
      await this.transactions.run(async (tx) => {
        await this.documents.update(id, changes, tx);
        await this.audit.record(
          context,
          {
            action: 'document.updated',
            entityType: ENTITY,
            entityId: id,
            before: snapshot(doc),
            after: snapshot({ ...doc, ...changes }),
          },
          tx,
        );
      });
    }
    return this.toDto(viewer, await this.mustFind(id), new Date());
  }

  /** §4: a soft delete; the file is purged after 30 days. */
  async remove(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<void> {
    const { viewer, doc } = await this.visibleLive(user, id);
    if (!documentsPolicy.canEdit(viewer, doc)) throw new ForbiddenException();
    await this.transactions.run(async (tx) => {
      if (!(await this.documents.softDelete(id, new Date(), tx))) {
        throw documentErrors.notFound();
      }
      await this.audit.record(
        context,
        {
          action: 'document.deleted',
          entityType: ENTITY,
          entityId: id,
          before: {
            ...snapshot(doc),
            recordType: doc.recordType,
            recordId: doc.recordId,
          },
        },
        tx,
      );
    });
  }

  /** Decisions: an admin restores within 30 days, if the record has room. */
  async restore(
    user: AuthUser,
    id: string,
    context: RequestContext,
  ): Promise<DocumentDto> {
    const viewer = await this.viewerOf(user);
    const doc = await this.documents.findById(id);
    if (!doc?.deletedAt) throw documentErrors.notFound();
    if (!documentsPolicy.canRestore(viewer, doc, new Date())) {
      throw documentErrors.restoreNotAllowed();
    }
    const recordType = doc.recordType!;
    const recordId = doc.recordId!;
    await this.transactions.run(async (tx) => {
      const record = await this.records.lock(recordType, recordId, tx);
      if (!record || record.deleted) throw documentErrors.restoreNotAllowed();
      const count = await this.documents.countLive(recordType, recordId, tx);
      if (count >= MAX_DOCUMENTS_PER_RECORD)
        throw documentErrors.limitReached();
      if (!(await this.documents.restore(id, tx))) {
        throw documentErrors.notFound();
      }
      await this.audit.record(
        context,
        {
          action: 'document.restored',
          entityType: ENTITY,
          entityId: id,
          after: { ...snapshot(doc), recordType, recordId },
        },
        tx,
      );
    });
    return this.toDto(viewer, await this.mustFind(id), new Date());
  }

  private async viewerOf(user: AuthUser): Promise<Viewer> {
    return { userId: user.id, scope: await this.access.scopeFor(user) };
  }

  /**
   * 404 unless the viewer can read the record (a record they cannot see
   * is not revealed); returns whether they may upload to it.
   */
  private async readableRecord(
    viewer: Viewer,
    type: RecordType,
    id: string,
  ): Promise<boolean> {
    const record = await this.records.find(type, id);
    if (
      !record ||
      record.deleted ||
      !documentsPolicy.readsRecord(viewer, record)
    ) {
      throw documentErrors.recordNotFound();
    }
    return documentsPolicy.canUpload(viewer, record);
  }

  private async lockLiveRecord(
    type: RecordType,
    id: string,
    tx: DbClient,
  ): Promise<void> {
    const record = await this.records.lock(type, id, tx);
    if (!record || record.deleted) throw documentErrors.recordNotFound();
  }

  /** A live document the user may see, or 404 (never revealing it). */
  private async visibleLive(
    user: AuthUser,
    id: string,
  ): Promise<{ viewer: Viewer; doc: DocumentRow }> {
    const viewer = await this.viewerOf(user);
    const doc = await this.documents.findById(id);
    if (
      !doc ||
      doc.deletedAt ||
      doc.recordDeleted ||
      !documentsPolicy.canSee(viewer, doc)
    ) {
      throw documentErrors.notFound();
    }
    return { viewer, doc };
  }

  private async mustFind(id: string): Promise<DocumentRow> {
    const doc = await this.documents.findById(id);
    if (!doc) throw documentErrors.notFound();
    return doc;
  }

  private toDto(viewer: Viewer, row: DocumentRow, now: Date): DocumentDto {
    return {
      id: row.id,
      type: row.type,
      fileName: row.fileName,
      format: formatOf(row.storageKey),
      sizeBytes: row.sizeBytes,
      sensitive: documentsPolicy.isSensitive(row.type),
      contractFile: row.contractFile,
      createdAt: row.createdAt.toISOString(),
      deletedAt: row.deletedAt?.toISOString() ?? null,
      uploadedBy: {
        id: row.uploadedById,
        name: nameOf(row.uploaderFirstName, row.uploaderLastName),
      },
      record:
        row.recordType && row.recordId
          ? {
              type: row.recordType,
              id: row.recordId,
              label: row.recordLabel ?? '',
            }
          : null,
      agent: row.recordAgentUserId
        ? {
            id: row.recordAgentUserId,
            name: nameOf(row.recordAgentFirstName, row.recordAgentLastName),
          }
        : null,
      canEdit: documentsPolicy.canEdit(viewer, row),
      canRestore: documentsPolicy.canRestore(viewer, row, now),
    };
  }

  /** Local midnight of a YYYY-MM-DD date in the agency's time zone, plus days. */
  private dayStart(date: string, plusDays: number): Date {
    const [year, month, day] = date.split('-').map(Number) as [
      number,
      number,
      number,
    ];
    return startOfLocalDay(
      { year, month, day: day + plusDays },
      this.config.agency.timeZone,
    );
  }

  /** Removes an uploaded file that was not saved; a failure is only logged. */
  private async forget(storageKey: string): Promise<void> {
    try {
      await this.storage.deletePrivateDocument(storageKey);
    } catch (error) {
      this.logger.warn('Could not remove an unsaved document', {
        storageKey,
        error: error instanceof Error ? error.message : String(error),
      });
    }
  }
}

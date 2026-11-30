import { Injectable } from '@nestjs/common';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { CacheService } from '../../common/cache/cache.service.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { TransactionRunner } from '../../prisma/transaction-runner.js';
import { type AuditSnapshot, AuditService } from '../audit/audit.service.js';
import type { SettingsDto, UpdateSettingsDto } from './dto/settings.dto.js';
import { settingsErrors } from './settings.errors.js';

const SETTINGS_ID = 1;
const CACHE_KEY = 'agency-settings';
/** A save clears the cache at once; the TTL only bounds a missed clear. */
const CACHE_TTL_SECONDS = 300;
/** Used only if the row has to be created outside the seed. */
const DEFAULT_NAME = 'Realtia';

/** The settings as the rest of the app reads them. */
export interface AgencySettings {
  name: string;
  branchName: string | null;
  defaultSaleCommissionRate: string;
  defaultRentalCommissionRate: string;
  stuckDealDays: number;
  version: number;
  updatedAt: string;
  updatedByName: string | null;
}

const SELECT = {
  name: true,
  branchName: true,
  defaultSaleCommissionRate: true,
  defaultRentalCommissionRate: true,
  stuckDealDays: true,
  version: true,
  updatedAt: true,
  updatedBy: { select: { firstName: true, lastName: true } },
} as const;

type Row = {
  name: string;
  branchName: string | null;
  defaultSaleCommissionRate: { toFixed(digits: number): string };
  defaultRentalCommissionRate: { toFixed(digits: number): string };
  stuckDealDays: number;
  version: number;
  updatedAt: Date;
  updatedBy: { firstName: string; lastName: string } | null;
};

const toSettings = (row: Row): AgencySettings => ({
  name: row.name,
  branchName: row.branchName,
  defaultSaleCommissionRate: row.defaultSaleCommissionRate.toFixed(2),
  defaultRentalCommissionRate: row.defaultRentalCommissionRate.toFixed(2),
  stuckDealDays: row.stuckDealDays,
  version: row.version,
  updatedAt: row.updatedAt.toISOString(),
  updatedByName: row.updatedBy
    ? `${row.updatedBy.firstName} ${row.updatedBy.lastName}`
    : null,
});

/** The fields an admin edits, for the audit row. */
const editable = (settings: AgencySettings): AuditSnapshot => ({
  name: settings.name,
  branchName: settings.branchName,
  defaultSaleCommissionRate: settings.defaultSaleCommissionRate,
  defaultRentalCommissionRate: settings.defaultRentalCommissionRate,
  stuckDealDays: settings.stuckDealDays,
});

/**
 * The agency's settings (docs/business/agency-settings.md): one row, cached
 * in Redis so every API instance and the worker see a save at once.
 */
@Injectable()
export class AgencySettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly transactions: TransactionRunner,
    private readonly cache: CacheService,
    private readonly config: AppConfigService,
    private readonly audit: AuditService,
  ) {}

  current(): Promise<AgencySettings> {
    return this.cache.getOrLoad(CACHE_KEY, CACHE_TTL_SECONDS, () =>
      this.load(),
    );
  }

  /** For admins: the settings plus the read-only regional values (§2). */
  async forAdmin(): Promise<SettingsDto> {
    const settings = await this.current();
    const { currency, timeZone } = this.config.agency;
    return { ...settings, currency, timeZone };
  }

  async update(
    input: UpdateSettingsDto,
    context: RequestContext,
  ): Promise<SettingsDto> {
    await this.ensureRow();
    const changed = await this.transactions.run(async (tx) => {
      await tx.$queryRaw`SELECT id FROM agency_settings WHERE id = ${SETTINGS_ID} FOR UPDATE`;
      const before = toSettings(
        await tx.agencySettings.findUniqueOrThrow({
          where: { id: SETTINGS_ID },
          select: SELECT,
        }),
      );
      // §4: two admins editing at once; the second save is refused.
      if (before.version !== input.version) throw settingsErrors.stale();
      const next: AuditSnapshot = {
        name: input.name,
        branchName: input.branchName,
        defaultSaleCommissionRate: input.defaultSaleCommissionRate.toFixed(2),
        defaultRentalCommissionRate:
          input.defaultRentalCommissionRate.toFixed(2),
        stuckDealDays: input.stuckDealDays,
      };
      const previous = editable(before);
      const keys = Object.keys(next).filter(
        (key) => next[key] !== previous[key],
      );
      if (keys.length === 0) return false;
      await tx.agencySettings.update({
        where: { id: SETTINGS_ID },
        data: {
          name: input.name,
          branchName: input.branchName,
          defaultSaleCommissionRate: input.defaultSaleCommissionRate,
          defaultRentalCommissionRate: input.defaultRentalCommissionRate,
          stuckDealDays: input.stuckDealDays,
          version: { increment: 1 },
          updatedById: context.actorId,
        },
      });
      await this.audit.record(
        context,
        {
          action: 'settings.updated',
          entityType: 'AgencySettings',
          entityId: null,
          before: Object.fromEntries(
            keys.map((key) => [key, previous[key] ?? null]),
          ),
          after: Object.fromEntries(
            keys.map((key) => [key, next[key] ?? null]),
          ),
        },
        tx,
      );
      return true;
    });
    if (changed) await this.cache.invalidate(CACHE_KEY);
    return this.forAdmin();
  }

  private async load(): Promise<AgencySettings> {
    await this.ensureRow();
    return toSettings(
      await this.prisma.agencySettings.findUniqueOrThrow({
        where: { id: SETTINGS_ID },
        select: SELECT,
      }),
    );
  }

  /**
   * §2: on first use the row is created from today's configuration, so
   * nothing changes until an admin edits it. Safe when two start at once.
   */
  private async ensureRow(): Promise<void> {
    const agency = this.config.agency;
    await this.prisma.agencySettings.createMany({
      data: [
        {
          id: SETTINGS_ID,
          name: DEFAULT_NAME,
          defaultSaleCommissionRate: agency.defaultSaleCommissionRate,
          defaultRentalCommissionRate: agency.defaultRentalCommissionRate,
          stuckDealDays: agency.stuckDealDays,
        },
      ],
      skipDuplicates: true,
    });
  }
}

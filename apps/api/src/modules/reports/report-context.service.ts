import { ForbiddenException, Injectable } from '@nestjs/common';
import { UserRole, UserStatus } from '../../generated/prisma/client.js';
import {
  type DateRange,
  resolvePeriod,
} from '../../common/time/agency-period.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { AgencySettingsService } from '../settings/agency-settings.service.js';
import type { ReportScope } from '../reporting/report-scope.js';
import type { ReportFiltersDto } from './dto/report-query.dto.js';
import { reportErrors } from './reports.errors.js';

/** Reports (and exports) only admins may see: reports.md §2, audit-log.md §3. */
export const ADMIN_ONLY_REPORTS = new Set(['agents', 'audit-log']);

const MAX_RANGE_DAYS = 3 * 366;

export interface ReportContext {
  isAdmin: boolean;
  scope: ReportScope;
  period: DateRange;
  timeZone: string;
  /** Open deals unchanged this many days are stuck (config). */
  stuckDays: number;
}

/**
 * Who sees what (reports.md §2), worked out from the viewer's current role
 * on every call, so the export job re-checks it too and never trusts stored
 * filters: an agent is always scoped to their own profile, whatever the
 * filters say; only admins may filter by agent or open admin-only reports.
 */
@Injectable()
export class ReportContextService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: AppConfigService,
    private readonly settings: AgencySettingsService,
  ) {}

  async resolve(
    userId: string,
    report: string,
    filters: ReportFiltersDto,
  ): Promise<ReportContext> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        status: true,
        agentProfile: { select: { id: true } },
      },
    });
    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new ForbiddenException();
    }
    const isAdmin = user.role === UserRole.ADMIN;
    if (!isAdmin && (user.role !== UserRole.AGENT || !user.agentProfile)) {
      throw new ForbiddenException();
    }
    if (!isAdmin && ADMIN_ONLY_REPORTS.has(report)) {
      throw new ForbiddenException();
    }
    const { currency, timeZone } = this.config.agency;
    // An admin sets the threshold (agency-settings.md §3): applies at once.
    const { stuckDealDays } = await this.settings.current();
    return {
      isAdmin,
      timeZone,
      stuckDays: stuckDealDays,
      period: this.period(filters, timeZone),
      scope: {
        currency,
        agentProfileId: isAdmin
          ? await this.agentProfileOf(filters.agentId)
          : (user.agentProfile?.id ?? null),
        dealType: filters.dealType ?? null,
      },
    };
  }

  /** The admin's agent filter (a user id) as a profile id. */
  private async agentProfileOf(
    userId: string | undefined,
  ): Promise<string | null> {
    if (!userId) return null;
    const profile = await this.prisma.agentProfile.findUnique({
      where: { userId },
      select: { id: true },
    });
    // An unknown agent matches nothing rather than everything.
    return profile?.id ?? '00000000-0000-0000-0000-000000000000';
  }

  private period(filters: ReportFiltersDto, timeZone: string): DateRange {
    if (filters.period === 'custom' && (!filters.from || !filters.to)) {
      throw reportErrors.invalidPeriod(
        'A custom range needs a start and an end date.',
      );
    }
    let period: DateRange;
    try {
      period = resolvePeriod(
        { preset: filters.period, from: filters.from, to: filters.to },
        new Date(),
        timeZone,
      );
    } catch {
      throw reportErrors.invalidPeriod(
        'The end date must not be before the start date.',
      );
    }
    const days = (period.end.getTime() - period.start.getTime()) / 86_400_000;
    if (days > MAX_RANGE_DAYS) {
      throw reportErrors.invalidPeriod(
        'Choose a range of at most three years.',
      );
    }
    return { start: period.start, end: period.end };
  }
}

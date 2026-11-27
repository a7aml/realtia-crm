import { Injectable } from '@nestjs/common';
import { UserStatus } from '../../generated/prisma/client.js';
import type { RequestContext } from '../../common/auth/request-context.decorator.js';
import { generatePassword } from '../../common/security/generate-password.js';
import { hashPassword } from '../../common/security/password-hasher.js';
import { findPasswordProblem } from '../../common/security/password-policy.js';
import { resolvePeriod } from '../../common/time/agency-period.js';
import { normalizeEmail } from '../../common/utils/normalize-email.js';
import { AppConfigService } from '../../config/app-config.service.js';
import { AuditService } from '../audit/audit.service.js';
import { authErrors } from '../auth/auth.errors.js';
import { SessionsService } from '../auth/services/sessions.service.js';
import { AgentsQueryRepository } from './agents-query.repository.js';
import { agentErrors } from './agents.errors.js';
import { toAuditSnapshot, toDetail, toListItem } from './agents.mapper.js';
import { agentsPolicy } from './agents.policy.js';
import { AgentsRepository } from './agents.repository.js';
import type {
  AgentChanges,
  AgentListFilter,
  AgentRecord,
} from './agents.types.js';
import type { CreateAgentDto, UpdateAgentDto } from './dto/agent-input.dto.js';
import type {
  AgentDetailDto,
  AgentListResponseDto,
  AgentWithPasswordDto,
  OpenRecordsDto,
  TemporaryPasswordDto,
} from './dto/agent-responses.dto.js';

const ENTITY = 'User';

/** Agents management (docs/business/admin.md §3). Callers are admins only. */
@Injectable()
export class AgentsService {
  constructor(
    private readonly agents: AgentsRepository,
    private readonly queries: AgentsQueryRepository,
    private readonly sessions: SessionsService,
    private readonly audit: AuditService,
    private readonly config: AppConfigService,
  ) {}

  async list(filter: AgentListFilter): Promise<AgentListResponseDto> {
    const { currency, timeZone } = this.config.agency;
    const month = resolvePeriod({ preset: 'this-month' }, new Date(), timeZone);
    const { rows, total } = await this.queries.list({
      ...filter,
      month,
      currency,
    });
    return {
      items: rows.map((row) => toListItem(row, currency)),
      page: filter.page,
      pageSize: filter.pageSize,
      total,
    };
  }

  async get(id: string): Promise<AgentDetailDto> {
    const agent = await this.find(id);
    const { currency, timeZone } = this.config.agency;
    const now = new Date();
    const stats = await this.queries.stats(agent.profileId, {
      month: resolvePeriod({ preset: 'this-month' }, now, timeZone),
      year: resolvePeriod({ preset: 'this-year' }, now, timeZone),
      currency,
    });
    return toDetail(agent, stats, currency);
  }

  async openRecords(id: string): Promise<OpenRecordsDto> {
    return this.agents.countOpenRecords((await this.find(id)).profileId);
  }

  /** §3.1: user + profile in one transaction; the password is returned once. */
  async create(
    input: CreateAgentDto,
    context: RequestContext,
  ): Promise<AgentWithPasswordDto> {
    const email = normalizeEmail(input.email);
    const licenseNumber = input.licenseNumber ?? null;
    await this.assertUnique({ email, licenseNumber });
    const temporaryPassword = this.temporaryPassword(
      input.temporaryPassword,
      email,
    );
    const id = await this.agents.create({
      firstName: input.firstName,
      lastName: input.lastName,
      email,
      phone: input.phone,
      licenseNumber,
      saleCommissionRate: input.saleCommissionRate.toFixed(2),
      rentalCommissionRate: input.rentalCommissionRate.toFixed(2),
      passwordHash: await hashPassword(temporaryPassword),
    });
    const agent = await this.find(id);
    await this.record(context, 'agent.created', id, null, agent);
    return { agent: await this.get(id), temporaryPassword };
  }

  /** §3.5: new commission rates apply to future commissions only. */
  async update(
    id: string,
    input: UpdateAgentDto,
    context: RequestContext,
  ): Promise<AgentDetailDto> {
    const before = await this.find(id);
    const changes: AgentChanges = {
      firstName: input.firstName,
      lastName: input.lastName,
      email:
        input.email === undefined ? undefined : normalizeEmail(input.email),
      phone: input.phone,
      licenseNumber: input.licenseNumber,
      saleCommissionRate: input.saleCommissionRate?.toFixed(2),
      rentalCommissionRate: input.rentalCommissionRate?.toFixed(2),
    };
    await this.assertUnique(changes, before);
    await this.agents.update(before, changes);
    await this.record(
      context,
      'agent.updated',
      id,
      before,
      await this.find(id),
    );
    return this.get(id);
  }

  /** §3.6: new temporary password, forced change, every session ended. */
  async resetPassword(
    id: string,
    requested: string | undefined,
    context: RequestContext,
  ): Promise<TemporaryPasswordDto> {
    const agent = await this.find(id);
    const temporaryPassword = this.temporaryPassword(requested, agent.email);
    await this.agents.setTemporaryPassword(
      id,
      await hashPassword(temporaryPassword),
    );
    await this.sessions.revokeAll(id);
    await this.record(context, 'agent.password_reset', id, null, null);
    return { temporaryPassword };
  }

  /** §3.7: sessions end immediately; all data is kept. */
  async suspend(id: string, context: RequestContext): Promise<AgentDetailDto> {
    const agent = await this.find(id);
    agentsPolicy.assertCanSuspend(agent);
    await this.agents.setStatus(id, UserStatus.SUSPENDED);
    await this.sessions.revokeAll(id);
    await this.record(
      context,
      'agent.suspended',
      id,
      agent,
      await this.find(id),
    );
    return this.get(id);
  }

  async reactivate(
    id: string,
    context: RequestContext,
  ): Promise<AgentDetailDto> {
    const agent = await this.find(id);
    agentsPolicy.assertCanReactivate(agent);
    await this.agents.setStatus(id, UserStatus.ACTIVE);
    await this.record(
      context,
      'agent.reactivated',
      id,
      agent,
      await this.find(id),
    );
    return this.get(id);
  }

  /** §3.9: only an agent who never signed in and has no records. */
  async delete(id: string, context: RequestContext): Promise<void> {
    const agent = await this.find(id);
    agentsPolicy.assertCanDelete(
      agent,
      await this.agents.hasRelatedRecords(agent),
    );
    await this.agents.delete(agent);
    await this.record(context, 'agent.deleted', id, agent, null);
  }

  /** The agent, or AGENT_NOT_FOUND (also for admins and other roles). */
  async find(id: string): Promise<AgentRecord> {
    const agent = await this.agents.findById(id);
    if (!agent) {
      throw agentErrors.notFound();
    }
    return agent;
  }

  /** The admin's password if it passes the policy, else a generated one. */
  private temporaryPassword(
    requested: string | undefined,
    email: string,
  ): string {
    if (requested === undefined) {
      return generatePassword(email);
    }
    const problem = findPasswordProblem(requested, email);
    if (problem) {
      throw authErrors.weakPassword(problem, 'temporaryPassword');
    }
    return requested;
  }

  private async assertUnique(
    values: { email?: string; licenseNumber?: string | null },
    current?: AgentRecord,
  ): Promise<void> {
    if (
      values.email &&
      (await this.agents.isEmailTaken(values.email, current?.id))
    ) {
      throw agentErrors.emailTaken();
    }
    if (
      values.licenseNumber &&
      (await this.agents.isLicenseTaken(
        values.licenseNumber,
        current?.profileId,
      ))
    ) {
      throw agentErrors.licenseTaken();
    }
  }

  private record(
    context: RequestContext,
    action: string,
    entityId: string,
    before: AgentRecord | null,
    after: AgentRecord | null,
  ): Promise<void> {
    return this.audit.record(context, {
      action,
      entityType: ENTITY,
      entityId,
      before: before && toAuditSnapshot(before),
      after: after && toAuditSnapshot(after),
    });
  }
}

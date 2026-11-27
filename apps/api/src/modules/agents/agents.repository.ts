import { Injectable } from '@nestjs/common';
import {
  DealStage,
  Prisma,
  UserRole,
  UserStatus,
} from '../../generated/prisma/client.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import type {
  AgentChanges,
  AgentRecord,
  NewAgent,
  OpenRecordCounts,
} from './agents.types.js';

const AGENT_SELECT = {
  id: true,
  firstName: true,
  lastName: true,
  email: true,
  phone: true,
  status: true,
  mustChangePassword: true,
  lastLoginAt: true,
  createdAt: true,
  agentProfile: {
    select: {
      id: true,
      licenseNumber: true,
      saleCommissionRate: true,
      rentalCommissionRate: true,
    },
  },
} satisfies Prisma.UserSelect;

type AgentRow = Prisma.UserGetPayload<{ select: typeof AGENT_SELECT }>;

export const OPEN_DEAL_STAGES = [
  DealStage.NEW,
  DealStage.VIEWING,
  DealStage.OFFER,
  DealStage.NEGOTIATION,
  DealStage.CONTRACT,
];

function toRecord(row: AgentRow): AgentRecord | null {
  if (!row.agentProfile) return null;
  const { agentProfile, ...user } = row;
  return {
    ...user,
    profileId: agentProfile.id,
    licenseNumber: agentProfile.licenseNumber,
    saleCommissionRate: agentProfile.saleCommissionRate?.toFixed(2) ?? null,
    rentalCommissionRate: agentProfile.rentalCommissionRate?.toFixed(2) ?? null,
  };
}

/** Agent accounts: users with role AGENT and their profile. */
@Injectable()
export class AgentsRepository {
  constructor(private readonly prisma: PrismaService) {}

  async findById(id: string): Promise<AgentRecord | null> {
    const row = await this.prisma.user.findFirst({
      where: { id, role: UserRole.AGENT, deletedAt: null },
      select: AGENT_SELECT,
    });
    return row ? toRecord(row) : null;
  }

  async isEmailTaken(email: string, exceptUserId?: string): Promise<boolean> {
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true },
    });
    return user !== null && user.id !== exceptUserId;
  }

  async isLicenseTaken(
    licenseNumber: string,
    exceptProfileId?: string,
  ): Promise<boolean> {
    const profile = await this.prisma.agentProfile.findUnique({
      where: { licenseNumber },
      select: { id: true },
    });
    return profile !== null && profile.id !== exceptProfileId;
  }

  /** User and profile are created together or not at all. */
  async create(agent: NewAgent): Promise<string> {
    const { licenseNumber, saleCommissionRate, rentalCommissionRate, ...user } =
      agent;
    return this.prisma.$transaction(async (tx) => {
      const created = await tx.user.create({
        data: {
          ...user,
          role: UserRole.AGENT,
          status: UserStatus.ACTIVE,
          mustChangePassword: true,
        },
        select: { id: true },
      });
      await tx.agentProfile.create({
        data: {
          userId: created.id,
          licenseNumber,
          saleCommissionRate,
          rentalCommissionRate,
        },
      });
      return created.id;
    });
  }

  async update(agent: AgentRecord, changes: AgentChanges): Promise<void> {
    const { licenseNumber, saleCommissionRate, rentalCommissionRate, ...user } =
      changes;
    await this.prisma.$transaction([
      this.prisma.user.update({ where: { id: agent.id }, data: user }),
      this.prisma.agentProfile.update({
        where: { id: agent.profileId },
        data: { licenseNumber, saleCommissionRate, rentalCommissionRate },
      }),
    ]);
  }

  async setTemporaryPassword(id: string, passwordHash: string): Promise<void> {
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash, mustChangePassword: true },
    });
  }

  async setStatus(id: string, status: UserStatus): Promise<void> {
    await this.prisma.user.update({ where: { id }, data: { status } });
  }

  async countOpenRecords(profileId: string): Promise<OpenRecordCounts> {
    const [clients, owners, properties, deals] = await this.prisma.$transaction(
      [
        this.prisma.client.count({
          where: {
            assignedAgentId: profileId,
            deletedAt: null,
            status: { in: ['LEAD', 'ACTIVE'] },
          },
        }),
        this.prisma.owner.count({
          where: { assignedAgentId: profileId, deletedAt: null },
        }),
        this.prisma.property.count({
          where: { agentId: profileId, deletedAt: null },
        }),
        this.prisma.deal.count({
          where: {
            agentId: profileId,
            deletedAt: null,
            stage: { in: OPEN_DEAL_STAGES },
          },
        }),
      ],
    );
    return { clients, owners, properties, deals };
  }

  /** True if any record anywhere points at this agent (delete rule §3.9). */
  async hasRelatedRecords(agent: AgentRecord): Promise<boolean> {
    const byProfile = { agentId: agent.profileId };
    const byUser = agent.id;
    const checks = await Promise.all([
      this.prisma.client.findFirst({
        where: { assignedAgentId: agent.profileId },
        select: { id: true },
      }),
      this.prisma.owner.findFirst({
        where: { assignedAgentId: agent.profileId },
        select: { id: true },
      }),
      this.prisma.property.findFirst({
        where: byProfile,
        select: { id: true },
      }),
      this.prisma.viewing.findFirst({ where: byProfile, select: { id: true } }),
      this.prisma.deal.findFirst({ where: byProfile, select: { id: true } }),
      this.prisma.commission.findFirst({
        where: byProfile,
        select: { id: true },
      }),
      this.prisma.activity.findFirst({
        where: { createdById: byUser },
        select: { id: true },
      }),
      this.prisma.task.findFirst({
        where: { OR: [{ assignedToId: byUser }, { createdById: byUser }] },
        select: { id: true },
      }),
      this.prisma.message.findFirst({
        where: { senderId: byUser },
        select: { id: true },
      }),
      this.prisma.document.findFirst({
        where: { uploadedById: byUser },
        select: { id: true },
      }),
      this.prisma.offer.findFirst({
        where: { createdById: byUser },
        select: { id: true },
      }),
      this.prisma.dealStageHistory.findFirst({
        where: { changedById: byUser },
        select: { id: true },
      }),
      this.prisma.conversationParticipant.findFirst({
        where: { userId: byUser },
        select: { userId: true },
      }),
    ]);
    return checks.some((found) => found !== null);
  }

  /** Profile first (it references the user); refresh tokens cascade. */
  async delete(agent: AgentRecord): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.agentProfile.delete({ where: { id: agent.profileId } }),
      this.prisma.user.delete({ where: { id: agent.id } }),
    ]);
  }
}

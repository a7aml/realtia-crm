import { Controller, Get, Query } from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import { AuditLogService } from './audit-log.service.js';
import {
  AuditActorDto,
  AuditLogPageDto,
  AuditLogQueryDto,
} from './dto/audit-log.dto.js';

/** The audit trail, read only, for admins (audit-log.md §3). */
@ApiTags('admin: audit log')
@Roles(UserRole.ADMIN)
@Controller('admin/audit-log')
export class AuditLogController {
  constructor(private readonly auditLog: AuditLogService) {}

  @Get()
  @ApiOkResponse({ type: AuditLogPageDto })
  list(@Query() query: AuditLogQueryDto): Promise<AuditLogPageDto> {
    return this.auditLog.list(query);
  }

  @Get('actors')
  @ApiOkResponse({ type: AuditActorDto, isArray: true })
  actors(): Promise<AuditActorDto[]> {
    return this.auditLog.actors();
  }
}

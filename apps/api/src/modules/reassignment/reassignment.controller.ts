import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Res,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import {
  ConfirmReassignDto,
  ReassignRequestDto,
} from './dto/reassignment-input.dto.js';
import {
  ReassignJobDto,
  ReassignPreviewDto,
  ReassignResultDto,
  UnassignedWorkDto,
} from './dto/reassignment-responses.dto.js';
import { ReassignmentService } from './reassignment.service.js';

/**
 * Reassignment (docs/business/reassignment.md). Admins only: an agent gets
 * 403 from the role guard on every route.
 */
@ApiTags('reassignment')
@Roles(UserRole.ADMIN)
@Controller('admin/reassignments')
export class ReassignmentController {
  constructor(private readonly reassignment: ReassignmentService) {}

  /** Counts and conflicts; nothing changes. */
  @Post('preview')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: ReassignPreviewDto })
  preview(@Body() body: ReassignRequestDto): Promise<ReassignPreviewDto> {
    return this.reassignment.preview(body);
  }

  /** 200 with the report, or 202 with a job id for large moves. */
  @Post('confirm')
  @ApiOkResponse({ type: ReassignResultDto })
  async confirm(
    @Body() body: ConfirmReassignDto,
    @ReqContext() context: RequestContext,
    @Res({ passthrough: true }) response: Response,
  ): Promise<ReassignResultDto> {
    const result = await this.reassignment.confirm(body, context);
    response.status(
      result.status === 'QUEUED' ? HttpStatus.ACCEPTED : HttpStatus.OK,
    );
    return result;
  }

  @Get('jobs/:id')
  @ApiOkResponse({ type: ReassignJobDto })
  job(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
  ): Promise<ReassignJobDto> {
    return this.reassignment.job(id);
  }

  /** Suspended agents who still own open records (§4). */
  @Get('unassigned')
  @ApiOkResponse({ type: UnassignedWorkDto })
  unassigned(): Promise<UnassignedWorkDto> {
    return this.reassignment.unassigned();
  }
}

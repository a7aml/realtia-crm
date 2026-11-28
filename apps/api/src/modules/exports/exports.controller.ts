import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ApiAcceptedResponse, ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { CreateExportDto } from './dto/create-export.dto.js';
import { ExportDownloadDto, ExportDto } from './dto/export.dto.js';
import { ExportsService } from './exports.service.js';

/** CSV exports of report tables (reports.md §4). Own exports only. */
@ApiTags('exports')
@Roles(UserRole.AGENT, UserRole.ADMIN)
@Controller('exports')
export class ExportsController {
  constructor(private readonly exports: ExportsService) {}

  @Post()
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiAcceptedResponse({ type: ExportDto })
  create(
    @Body() input: CreateExportDto,
    @ReqContext() context: RequestContext,
  ): Promise<ExportDto> {
    return this.exports.create(input, context);
  }

  @Get()
  @ApiOkResponse({ type: ExportDto, isArray: true })
  list(@ReqContext() context: RequestContext): Promise<ExportDto[]> {
    return this.exports.list(context.actorId);
  }

  @Get(':id/download')
  @ApiOkResponse({ type: ExportDownloadDto })
  download(
    @Param('id', new ParseUUIDPipe({ version: '7' })) id: string,
    @ReqContext() context: RequestContext,
  ): Promise<ExportDownloadDto> {
    return this.exports.download(context.actorId, id);
  }
}

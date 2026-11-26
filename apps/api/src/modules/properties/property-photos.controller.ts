import {
  Body,
  Controller,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import type { AuthUser } from '../../common/auth/auth-user.js';
import { CurrentUser, Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { UploadRateLimit } from '../../common/rate-limit/upload-rate-limit.decorator.js';
import { PropertyId } from './properties.controller.js';
import {
  ConfirmPhotoDto,
  ReorderPhotosDto,
} from './dto/property-action.dto.js';
import {
  PropertyDetailDto,
  UploadTicketDto,
} from './dto/property-responses.dto.js';
import { PropertyPhotosService } from './property-photos.service.js';

const PhotoId = () => Param('photoId', new ParseUUIDPipe({ version: '7' }));

/** Photos of an agent's own listing (properties.md §5, storage.md). */
@ApiTags('properties')
@Roles(UserRole.AGENT)
@Controller('properties/:id/photos')
export class PropertyPhotosController {
  constructor(private readonly photos: PropertyPhotosService) {}

  /** The browser uploads straight to storage with this; the API never sees the file. */
  @Post('upload-signature')
  @UploadRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: UploadTicketDto })
  uploadSignature(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
  ): Promise<UploadTicketDto> {
    return this.photos.createUploadTicket(user, id);
  }

  /** After the upload: checks the stored file and adds it to the listing. */
  @Post()
  @UploadRateLimit()
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PropertyDetailDto })
  confirm(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @Body() body: ConfirmPhotoDto,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.photos.confirm(user, id, body.storageKey, context);
  }

  @Patch('order')
  @ApiOkResponse({ type: PropertyDetailDto })
  reorder(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @Body() body: ReorderPhotosDto,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.photos.reorder(user, id, body.photoIds, context);
  }

  @Post(':photoId/cover')
  @HttpCode(HttpStatus.OK)
  @ApiOkResponse({ type: PropertyDetailDto })
  setCover(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @PhotoId() photoId: string,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.photos.setCover(user, id, photoId, context);
  }

  /** Returns the listing, so the next cover shows at once. */
  @Delete(':photoId')
  @ApiOkResponse({ type: PropertyDetailDto })
  remove(
    @CurrentUser() user: AuthUser,
    @PropertyId() id: string,
    @PhotoId() photoId: string,
    @ReqContext() context: RequestContext,
  ): Promise<PropertyDetailDto> {
    return this.photos.remove(user, id, photoId, context);
  }
}

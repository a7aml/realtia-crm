import {
  Body,
  Controller,
  Delete,
  Get,
  Patch,
  Post,
  Put,
} from '@nestjs/common';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { UserRole } from '../../generated/prisma/client.js';
import { Roles } from '../../common/auth/auth.decorators.js';
import {
  ReqContext,
  type RequestContext,
} from '../../common/auth/request-context.decorator.js';
import { UploadRateLimit } from '../../common/rate-limit/upload-rate-limit.decorator.js';
import { UploadTicketDto } from '../properties/dto/property-responses.dto.js';
import { AccountService } from './account.service.js';
import {
  AccountDto,
  ConfirmAvatarDto,
  UpdateAccountDto,
} from './dto/account.dto.js';

/**
 * The signed-in user's own account (account.md; client-portal.md §2 for
 * portal users). Avatars stay staff only.
 */
@ApiTags('account')
@Roles(UserRole.AGENT, UserRole.ADMIN, UserRole.CLIENT, UserRole.OWNER)
@Controller('account')
export class AccountController {
  constructor(private readonly account: AccountService) {}

  @Get()
  @ApiOkResponse({ type: AccountDto })
  get(@ReqContext() context: RequestContext): Promise<AccountDto> {
    return this.account.get(context.actorId);
  }

  @Patch()
  @ApiOkResponse({ type: AccountDto })
  update(
    @Body() input: UpdateAccountDto,
    @ReqContext() context: RequestContext,
  ): Promise<AccountDto> {
    return this.account.update(input, context);
  }

  @Post('avatar/upload')
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @UploadRateLimit()
  @ApiOkResponse({ type: UploadTicketDto })
  avatarUpload(@ReqContext() context: RequestContext): UploadTicketDto {
    return this.account.createAvatarUpload(context.actorId);
  }

  @Put('avatar')
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @UploadRateLimit()
  @ApiOkResponse({ type: AccountDto })
  confirmAvatar(
    @Body() input: ConfirmAvatarDto,
    @ReqContext() context: RequestContext,
  ): Promise<AccountDto> {
    return this.account.confirmAvatar(input.storageKey, context);
  }

  @Delete('avatar')
  @Roles(UserRole.AGENT, UserRole.ADMIN)
  @ApiOkResponse({ type: AccountDto })
  removeAvatar(@ReqContext() context: RequestContext): Promise<AccountDto> {
    return this.account.removeAvatar(context);
  }
}

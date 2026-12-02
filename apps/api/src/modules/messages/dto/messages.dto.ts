import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { ConversationType } from '../../../generated/prisma/client.js';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';
import { MAX_MESSAGE_LENGTH } from '../messages.types.js';

/**
 * Agents name the client or owner (one of the two); portal users send
 * nothing and get the conversation with their agent.
 */
export class OpenConversationDto {
  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  clientId?: string;

  @ApiPropertyOptional({ format: 'uuid' })
  @IsOptional()
  @IsUUID()
  ownerId?: string;
}

export class ListConversationsQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Name contains' })
  @Transform(trim)
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;
}

export class ListMessagesQueryDto {
  @ApiPropertyOptional({
    format: 'uuid',
    description: 'Older than this message (the oldest one shown)',
  })
  @IsOptional()
  @IsUUID()
  before?: string;

  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 100 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit = 30;
}

export class SendMessageDto {
  @ApiProperty({ minLength: 1, maxLength: MAX_MESSAGE_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_MESSAGE_LENGTH)
  body!: string;
}

export class CounterpartDto {
  @ApiProperty() name!: string;
  @ApiProperty({ enum: ['CLIENT', 'OWNER', 'AGENT'] })
  role!: 'CLIENT' | 'OWNER' | 'AGENT';
  @ApiProperty({
    format: 'uuid',
    nullable: true,
    description: 'Agents: the client or owner record',
  })
  recordId!: string | null;
}

export class LastMessageDto {
  @ApiProperty({ nullable: true, description: 'Null when deleted' })
  preview!: string | null;
  @ApiProperty() sentByMe!: boolean;
  @ApiProperty({ format: 'date-time' }) sentAt!: string;
}

export class ConversationDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ConversationType }) type!: ConversationType;
  @ApiProperty({ type: CounterpartDto }) with!: CounterpartDto;
  @ApiProperty({ type: LastMessageDto, nullable: true })
  lastMessage!: LastMessageDto | null;
  @ApiProperty() unreadCount!: number;
  @ApiProperty({ description: 'The other side can no longer read it' })
  closed!: boolean;
}

export class ConversationPageDto {
  @ApiProperty({ type: [ConversationDto] }) items!: ConversationDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class MessageDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ nullable: true, description: 'Null once deleted' })
  body!: string | null;
  @ApiProperty() deleted!: boolean;
  @ApiProperty() sentByMe!: boolean;
  @ApiProperty() senderName!: string;
  @ApiProperty({ format: 'date-time' }) sentAt!: string;
  @ApiProperty() canDelete!: boolean;
}

export class MessagePageDto {
  @ApiProperty({ type: ConversationDto }) conversation!: ConversationDto;
  @ApiProperty({ type: [MessageDto], description: 'Newest first' })
  items!: MessageDto[];
  @ApiProperty({ description: 'Older messages exist' }) hasMore!: boolean;
  @ApiProperty({
    format: 'date-time',
    nullable: true,
    description: 'When the other side last read ("Seen")',
  })
  otherReadAt!: string | null;
}

export class UnreadCountDto {
  @ApiProperty() count!: number;
}

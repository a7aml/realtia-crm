import { ApiProperty, PickType } from '@nestjs/swagger';
import { Transform } from 'class-transformer';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { PaginationQueryDto } from '../../../common/pagination/pagination-query.dto.js';
import { trim } from '../../../common/utils/transforms.js';
import { MAX_MESSAGE_LENGTH } from '../assistant.types.js';

export class SendMessageDto {
  @ApiProperty({ minLength: 1, maxLength: MAX_MESSAGE_LENGTH })
  @Transform(trim)
  @IsString()
  @MinLength(1)
  @MaxLength(MAX_MESSAGE_LENGTH)
  content!: string;
}

export class ListConversationsQueryDto extends PickType(PaginationQueryDto, [
  'page',
  'pageSize',
] as const) {}

export class ConversationDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiProperty({ format: 'date-time' }) updatedAt!: string;
  @ApiProperty({ description: 'A turn is running; sending waits for it' })
  isAnswering!: boolean;
}

export class ConversationPageDto {
  @ApiProperty({ type: [ConversationDto] }) items!: ConversationDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export const MESSAGE_KINDS = [
  'agent',
  'assistant',
  'action',
  'confirm',
] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export class ActionDto {
  @ApiProperty({ example: 'book_viewing' }) tool!: string;
  @ApiProperty({ description: 'False when it was refused' }) ok!: boolean;
  @ApiProperty({ type: String, nullable: true }) error!: string | null;
}

/** A change waiting for the agent's Confirm or Cancel (ai-assistant.md §4). */
export class ConfirmCardDto {
  @ApiProperty({ format: 'uuid' }) actionId!: string;
  @ApiProperty({ example: 'change_deal_stage' }) tool!: string;
  @ApiProperty({
    type: Object,
    description: 'Every value the change will use, e.g. from and to stage',
  })
  summary!: Record<string, unknown>;
  @ApiProperty({ description: 'False once confirmed, cancelled or expired' })
  isPending!: boolean;
}

export class AssistantMessageDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: MESSAGE_KINDS }) kind!: MessageKind;
  @ApiProperty({ type: String, nullable: true }) text!: string | null;
  @ApiProperty({ type: ActionDto, nullable: true }) action!: ActionDto | null;
  @ApiProperty({ type: ConfirmCardDto, nullable: true })
  confirm!: ConfirmCardDto | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

export class ConversationDetailDto extends ConversationDto {
  @ApiProperty({ type: [AssistantMessageDto] })
  messages!: AssistantMessageDto[];
}

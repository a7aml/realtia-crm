import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ViewingStatus } from '../../../generated/prisma/client.js';

class PersonRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

class PropertyRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) district!:
    string | null;
}

/**
 * A viewing. On the listing agent's own listing, another agent's viewing
 * shows time and status only: client, notes and feedback are null
 * (decision 2026-11-26).
 */
export class ViewingDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiProperty({ format: 'date-time' }) endsAt!: string;
  @ApiProperty() durationMinutes!: number;
  @ApiProperty({ enum: ViewingStatus }) status!: ViewingStatus;
  @ApiProperty({ description: "True when it is the signed-in agent's viewing" })
  isMine!: boolean;
  @ApiProperty({ type: PropertyRefDto }) property!: PropertyRefDto;
  @ApiProperty({ type: PersonRefDto, description: "The agent's user id" })
  agent!: PersonRefDto;
  @ApiPropertyOptional({ nullable: true, type: PersonRefDto })
  client!: PersonRefDto | null;
  @ApiPropertyOptional({ nullable: true, type: String }) notes!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) cancelReason!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) feedback!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: Number }) rating!: number | null;
  @ApiProperty({
    enum: ViewingStatus,
    isArray: true,
    description: 'Statuses the signed-in agent may move it to now',
  })
  nextStatuses!: ViewingStatus[];
  @ApiProperty() canReschedule!: boolean;
  @ApiProperty() canGiveFeedback!: boolean;
}

export class ViewingListResponseDto {
  @ApiProperty({ type: [ViewingDto] }) items!: ViewingDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

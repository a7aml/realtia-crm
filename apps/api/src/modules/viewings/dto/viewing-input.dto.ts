import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsEnum,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  Max,
  MaxLength,
  Min,
} from 'class-validator';
import { ViewingStatus } from '../../../generated/prisma/client.js';
import { trim, trimOrNull } from '../../../common/utils/transforms.js';

/** viewings.md §2. */
export const MIN_DURATION = 15;
export const MAX_DURATION = 180;
export const DEFAULT_DURATION = 30;

/** An ISO date-time with its offset ("2026-12-01T10:30:00+08:00" or "…Z"). */
const ISO_WITH_OFFSET =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/** A time without an offset would be read in the server's zone: refused. */
const toInstant = ({ value }: { value: unknown }): unknown =>
  typeof value === 'string' && ISO_WITH_OFFSET.test(value)
    ? new Date(value)
    : value;

class ScheduleFields {
  @ApiProperty({
    example: '2026-12-01T10:30:00+08:00',
    description: 'ISO 8601 with an offset; stored in UTC',
  })
  @Transform(toInstant)
  @IsDate({ message: 'scheduledAt must be a date-time with its time zone' })
  scheduledAt!: Date;

  @ApiPropertyOptional({
    default: DEFAULT_DURATION,
    minimum: MIN_DURATION,
    maximum: MAX_DURATION,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_DURATION)
  @Max(MAX_DURATION)
  durationMinutes?: number;
}

export class CreateViewingDto extends ScheduleFields {
  @ApiProperty({ format: 'uuid', description: "One of the agent's clients" })
  @IsUUID()
  clientId!: string;

  @ApiProperty({
    format: 'uuid',
    description: 'An own listing, or another agent’s shared listing',
  })
  @IsUUID()
  propertyId!: string;

  @ApiPropertyOptional({ nullable: true, maxLength: 2000 })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  notes?: string | null;
}

export class RescheduleViewingDto extends ScheduleFields {}

export class ChangeViewingStatusDto {
  @ApiProperty({ enum: ViewingStatus })
  @IsEnum(ViewingStatus)
  status!: ViewingStatus;

  @ApiPropertyOptional({
    nullable: true,
    maxLength: 500,
    description: 'Required when the status is CANCELLED',
  })
  @Transform(trimOrNull)
  @IsOptional()
  @IsString()
  @MaxLength(500)
  cancelReason?: string | null;
}

export class ViewingFeedbackDto {
  @ApiProperty({ maxLength: 2000 })
  @Transform(trim)
  @IsString()
  @Length(1, 2000)
  feedback!: string;

  @ApiProperty({ minimum: 1, maximum: 5 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  rating!: number;
}

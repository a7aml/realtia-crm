import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  ValidateNested,
} from 'class-validator';

export const REASSIGN_MODES = ['SELECTED', 'ALL_FROM_AGENT'] as const;
export type ReassignMode = (typeof REASSIGN_MODES)[number];
const MAX_SELECTED = 1000;

/** What to move and to whom (reassignment.md §3). */
export class ReassignRequestDto {
  @ApiProperty({ enum: REASSIGN_MODES })
  @IsIn(REASSIGN_MODES)
  mode!: ReassignMode;

  @ApiProperty({ format: 'uuid', description: 'The target agent (user id)' })
  @IsUUID()
  toAgentId!: string;

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'SELECTED mode: clients to move',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SELECTED)
  @ArrayUnique()
  @IsUUID('7', { each: true })
  clientIds?: string[];

  @ApiPropertyOptional({
    type: [String],
    format: 'uuid',
    description: 'SELECTED mode: owners to move',
  })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(MAX_SELECTED)
  @ArrayUnique()
  @IsUUID('7', { each: true })
  ownerIds?: string[];

  @ApiPropertyOptional({
    format: 'uuid',
    description: 'ALL_FROM_AGENT mode: the agent to move from (user id)',
  })
  @IsOptional()
  @IsUUID()
  fromAgentId?: string;
}

export class ConflictDecisionDto {
  @ApiProperty({ format: 'uuid', description: 'The moved viewing' })
  @IsUUID('7')
  viewingId!: string;

  @ApiProperty({ enum: ['KEEP', 'CANCEL'] })
  @IsIn(['KEEP', 'CANCEL'])
  decision!: 'KEEP' | 'CANCEL';
}

export class ConfirmReassignDto extends ReassignRequestDto {
  @ApiProperty({ description: 'The snapshot the preview returned' })
  @IsString()
  @Length(64, 64)
  snapshot!: string;

  @ApiProperty({
    type: [ConflictDecisionDto],
    description: 'One decision per conflict of the preview',
  })
  @IsArray()
  @ArrayMaxSize(5000)
  @ValidateNested({ each: true })
  @Type(() => ConflictDecisionDto)
  decisions!: ConflictDecisionDto[];
}

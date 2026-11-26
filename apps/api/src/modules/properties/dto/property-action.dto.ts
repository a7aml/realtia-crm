import { ApiProperty } from '@nestjs/swagger';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEnum,
  IsString,
  IsUUID,
  MaxLength,
} from 'class-validator';
import { PropertyStatus } from '../../../generated/prisma/client.js';
import { MAX_PHOTOS_PER_PROPERTY } from '../properties.types.js';

export class ChangePropertyStatusDto {
  @ApiProperty({
    enum: PropertyStatus,
    description: 'SOLD and RENTED are set by deals, never here.',
  })
  @IsEnum(PropertyStatus)
  status!: PropertyStatus;
}

export class ConfirmPhotoDto {
  @ApiProperty({ description: 'The storageKey from the upload signature' })
  @IsString()
  @MaxLength(255)
  storageKey!: string;
}

export class ReorderPhotosDto {
  @ApiProperty({
    type: [String],
    description: 'Every photo id of the listing, in the new order',
  })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_PHOTOS_PER_PROPERTY)
  @IsUUID('7', { each: true })
  photoIds!: string[];
}

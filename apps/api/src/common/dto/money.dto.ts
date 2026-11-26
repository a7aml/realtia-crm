import { ApiProperty } from '@nestjs/swagger';

/** Money as a decimal string with its currency (never a float). */
export class MoneyDto {
  @ApiProperty({ example: '1250000.00' }) amount!: string;
  @ApiProperty({ example: 'SGD' }) currency!: string;
}

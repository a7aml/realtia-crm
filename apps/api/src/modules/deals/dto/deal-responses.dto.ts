import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  ClientStatus,
  CommissionStatus,
  ContractStatus,
  ContractType,
  DealLostReason,
  DealStage,
  ListingType,
  OfferParty,
  OfferStatus,
  PropertyStatus,
  ViewingStatus,
} from '../../../generated/prisma/client.js';
import { MoneyDto } from '../../../common/dto/money.dto.js';

const ACCESS = ['deal-agent', 'listing-agent', 'admin'];

class PersonRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() firstName!: string;
  @ApiProperty() lastName!: string;
}

class DealPropertyRefDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty() title!: string;
  @ApiPropertyOptional({ nullable: true, type: String }) district!:
    string | null;
  @ApiProperty({ enum: PropertyStatus }) status!: PropertyStatus;
}

/** What the deal agent may do now (empty for anyone else). */
export class DealMovesDto {
  @ApiPropertyOptional({ enum: DealStage, nullable: true })
  forward!: DealStage | null;
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'The requirement that blocks `forward` now, e.g. OFFER_NEEDED',
  })
  forwardBlockedBy!: string | null;
  @ApiPropertyOptional({ enum: DealStage, nullable: true })
  back!: DealStage | null;
  @ApiProperty() canLose!: boolean;
  @ApiProperty() canReopen!: boolean;
  @ApiProperty() canEdit!: boolean;
}

/** A deal on the board or in the list. */
export class DealCardDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: DealStage }) stage!: DealStage;
  @ApiProperty({ enum: ListingType }) dealType!: ListingType;
  @ApiProperty({ description: 'For optimistic concurrency on writes' })
  version!: number;
  @ApiPropertyOptional({
    type: MoneyDto,
    nullable: true,
    description: 'The final value once won, else the expected value',
  })
  value!: MoneyDto | null;
  @ApiProperty({ format: 'date-time' }) stageChangedAt!: string;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true })
  closedAt!: string | null;
  @ApiPropertyOptional({ enum: DealLostReason, nullable: true })
  lostReason!: DealLostReason | null;
  @ApiProperty({ type: PersonRefDto }) client!: PersonRefDto;
  @ApiProperty({ type: DealPropertyRefDto }) property!: DealPropertyRefDto;
  @ApiProperty({ type: PersonRefDto, description: "The agent's user id" })
  agent!: PersonRefDto;
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'Title of the earliest open task',
  })
  nextStep!: string | null;
  @ApiProperty({ enum: ACCESS }) access!: string;
  @ApiProperty({ type: DealMovesDto }) moves!: DealMovesDto;
}

export class DealListResponseDto {
  @ApiProperty({ type: [DealCardDto] }) items!: DealCardDto[];
  @ApiProperty() page!: number;
  @ApiProperty() pageSize!: number;
  @ApiProperty() total!: number;
}

export class BoardColumnDto {
  @ApiProperty({ enum: DealStage }) stage!: DealStage;
  @ApiProperty({ description: 'Every deal in the column' }) count!: number;
  @ApiProperty({
    type: MoneyDto,
    description: 'Sum of the column in the agency currency',
  })
  total!: MoneyDto;
  @ApiProperty({
    type: [DealCardDto],
    description: 'The newest deals; load the rest from GET /deals?stage=',
  })
  deals!: DealCardDto[];
}

export class DealBoardDto {
  @ApiProperty({ type: [BoardColumnDto] }) columns!: BoardColumnDto[];
}

class DealClientDto extends PersonRefDto {
  @ApiPropertyOptional({
    nullable: true,
    type: String,
    description: 'Hidden from the listing agent',
  })
  email!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) phone!: string | null;
  @ApiProperty({ enum: ClientStatus }) status!: ClientStatus;
}

class DealViewingDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ format: 'date-time' }) scheduledAt!: string;
  @ApiProperty({ enum: ViewingStatus }) status!: ViewingStatus;
  @ApiPropertyOptional({ nullable: true, type: Number }) rating!: number | null;
  @ApiPropertyOptional({ nullable: true, type: String }) feedback!:
    string | null;
}

export class DealOfferDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiPropertyOptional({ format: 'uuid', nullable: true, type: String })
  parentOfferId!: string | null;
  @ApiProperty({ enum: OfferParty }) madeBy!: OfferParty;
  @ApiProperty({ type: MoneyDto }) amount!: MoneyDto;
  @ApiProperty({ enum: OfferStatus }) status!: OfferStatus;
  @ApiPropertyOptional({ nullable: true, type: String }) conditions!:
    string | null;
  @ApiPropertyOptional({ nullable: true, type: String }) note!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  expiresAt!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  respondedAt!: string | null;
  @ApiProperty({ format: 'date-time' }) createdAt!: string;
}

class ContractDocumentDto {
  @ApiProperty() fileName!: string;
  @ApiProperty() sizeBytes!: number;
  @ApiProperty({ format: 'date-time' }) uploadedAt!: string;
}

class DealContractDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ enum: ContractType }) type!: ContractType;
  @ApiProperty({ enum: ContractStatus }) status!: ContractStatus;
  @ApiProperty({ type: MoneyDto }) price!: MoneyDto;
  @ApiProperty({ format: 'date-time' }) startDate!: string;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  endDate!: string | null;
  @ApiPropertyOptional({ format: 'date-time', nullable: true, type: String })
  signedAt!: string | null;
  @ApiPropertyOptional({ type: MoneyDto, nullable: true })
  deposit!: MoneyDto | null;
  @ApiPropertyOptional({ nullable: true, type: String }) terms!: string | null;
  @ApiPropertyOptional({ nullable: true, type: String })
  terminationReason!: string | null;
  @ApiPropertyOptional({ type: ContractDocumentDto, nullable: true })
  document!: ContractDocumentDto | null;
  @ApiProperty({
    enum: ContractStatus,
    isArray: true,
    description: 'Statuses the deal agent may move it to now',
  })
  nextStatuses!: ContractStatus[];
  @ApiProperty({ description: 'Draft: the deal agent may edit or delete it' })
  canEdit!: boolean;
  @ApiProperty({ description: 'The deal agent may upload or replace the PDF' })
  canUpload!: boolean;
  @ApiProperty({ description: 'The viewer may download the PDF' })
  canDownload!: boolean;
}

class DealCommissionDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiProperty({ type: MoneyDto }) amount!: MoneyDto;
  @ApiPropertyOptional({ nullable: true, type: String, example: '2.00' })
  rate!: string | null;
  @ApiPropertyOptional({
    enum: ['SALE', 'RENTAL'],
    nullable: true,
    description: 'What the rate applies to',
  })
  basis!: string | null;
  @ApiProperty({ enum: CommissionStatus }) status!: string;
}

class DealHistoryDto {
  @ApiProperty({ format: 'uuid' }) id!: string;
  @ApiPropertyOptional({ enum: DealStage, nullable: true })
  fromStage!: DealStage | null;
  @ApiProperty({ enum: DealStage }) toStage!: DealStage;
  @ApiPropertyOptional({ nullable: true, type: String }) note!: string | null;
  @ApiProperty({ format: 'date-time' }) changedAt!: string;
  @ApiPropertyOptional({ nullable: true, type: PersonRefDto })
  changedBy!: PersonRefDto | null;
}

/** The deal page (deals.md §5). */
export class DealDetailDto extends DealCardDto {
  @ApiPropertyOptional({ type: MoneyDto, nullable: true })
  expectedValue!: MoneyDto | null;
  @ApiPropertyOptional({ type: MoneyDto, nullable: true })
  finalValue!: MoneyDto | null;
  @ApiPropertyOptional({ nullable: true, type: String }) lostNote!:
    string | null;
  @ApiPropertyOptional({ enum: DealStage, nullable: true })
  lostAtStage!: DealStage | null;
  @ApiProperty({ type: DealClientDto }) declare client: DealClientDto;
  @ApiProperty({ type: [DealViewingDto] }) viewings!: DealViewingDto[];
  @ApiProperty({ type: [DealOfferDto] }) offers!: DealOfferDto[];
  @ApiPropertyOptional({ type: DealContractDto, nullable: true })
  contract!: DealContractDto | null;
  @ApiPropertyOptional({ type: DealCommissionDto, nullable: true })
  commission!: DealCommissionDto | null;
  @ApiProperty({ type: [DealHistoryDto] }) history!: DealHistoryDto[];
}

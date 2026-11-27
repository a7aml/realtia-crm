import {
  DealLostReason,
  DealStage,
  ListingType,
} from '../../src/generated/prisma/client.js';

export interface DealPlan {
  stage: DealStage;
  clientKey: string;
  propertyKey: string;
  /** Must match the property's listingType (database rules §4). */
  dealType: ListingType;
  lostReason?: DealLostReason;
  lostNote?: string;
}

const { NEW, VIEWING, OFFER, NEGOTIATION, CONTRACT, WON, LOST } = DealStage;

/** One deal in every stage, so every pipeline column has data. */
export const DEAL_PLANS: DealPlan[] = [
  {
    stage: NEW,
    clientKey: 'arjun',
    propertyKey: 'punggol-flat',
    dealType: ListingType.SALE,
  },
  {
    stage: VIEWING,
    clientKey: 'james',
    propertyKey: 'tiong-bahru-apt',
    dealType: ListingType.RENT,
  },
  {
    stage: OFFER,
    clientKey: 'nurul',
    propertyKey: 'novena-condo',
    dealType: ListingType.SALE,
  },
  {
    stage: NEGOTIATION,
    clientKey: 'wei-jie',
    propertyKey: 'orchard-condo',
    dealType: ListingType.SALE,
  },
  {
    stage: CONTRACT,
    clientKey: 'chen-family',
    propertyKey: 'marine-parade-condo',
    dealType: ListingType.SALE,
  },
  {
    stage: WON,
    clientKey: 'priya',
    propertyKey: 'bukit-timah-house',
    dealType: ListingType.SALE,
  },
  {
    stage: LOST,
    clientKey: 'sophie',
    propertyKey: 'tampines-flat',
    dealType: ListingType.RENT,
    lostReason: DealLostReason.OTHER,
    lostNote: 'Client relocated overseas before signing.',
  },
];

const PIPELINE: readonly DealStage[] = [
  NEW,
  VIEWING,
  OFFER,
  NEGOTIATION,
  CONTRACT,
  WON,
];
const LOST_PATH: readonly DealStage[] = [NEW, VIEWING, LOST];

/** The stages a deal passed through to reach `stage`, in order. */
export function stagePathTo(stage: DealStage): DealStage[] {
  if (stage === LOST) {
    return [...LOST_PATH];
  }
  return PIPELINE.slice(0, PIPELINE.indexOf(stage) + 1);
}

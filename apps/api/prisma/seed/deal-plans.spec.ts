import {
  DealStage,
  PropertyStatus,
} from '../../src/generated/prisma/client.js';
import { CLIENTS } from './client-data.js';
import { DEAL_PLANS, stagePathTo } from './deal-plans.js';
import { PROPERTIES } from './property-data.js';

describe('stagePathTo', () => {
  it('walks the pipeline from NEW to the target stage', () => {
    expect(stagePathTo(DealStage.OFFER)).toEqual([
      DealStage.NEW,
      DealStage.VIEWING,
      DealStage.OFFER,
    ]);
  });

  it('starts every deal at NEW', () => {
    expect(stagePathTo(DealStage.NEW)).toEqual([DealStage.NEW]);
  });

  it('loses a deal after a viewing', () => {
    expect(stagePathTo(DealStage.LOST)).toEqual([
      DealStage.NEW,
      DealStage.VIEWING,
      DealStage.LOST,
    ]);
  });
});

describe('DEAL_PLANS', () => {
  it('covers every deal stage', () => {
    const stages = new Set(DEAL_PLANS.map(({ stage }) => stage));

    expect(stages).toEqual(new Set(Object.values(DealStage)));
  });

  it("matches each deal's type to its property and uses known clients", () => {
    for (const plan of DEAL_PLANS) {
      const property = PROPERTIES.find(({ key }) => key === plan.propertyKey);

      expect(property?.listingType).toBe(plan.dealType);
      expect(property?.status).not.toBe(PropertyStatus.DRAFT);
      expect(CLIENTS.some(({ key }) => key === plan.clientKey)).toBe(true);
    }
  });
});

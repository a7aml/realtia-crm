import { ForbiddenException } from '@nestjs/common';
import { PropertyStatus } from '../../generated/prisma/client.js';
import { PropertyErrorCode } from './properties.errors.js';
import { propertiesPolicy, publishProblems } from './properties.policy.js';
import { image, property } from '../../../test/support/property-fixtures.js';

const S = PropertyStatus;

const codeOf = (run: () => void): string | undefined => {
  try {
    run();
    return undefined;
  } catch (error) {
    return (error as { code?: string }).code;
  }
};

describe('propertiesPolicy', () => {
  it('lets only agents write, as themselves', () => {
    expect(
      propertiesPolicy.writerAgentId({ kind: 'agent', agentProfileId: 'a' }),
    ).toBe('a');
    expect(() => propertiesPolicy.writerAgentId({ kind: 'agency' })).toThrow(
      ForbiddenException,
    );
  });

  it('shows the owner to admins and the listing agent only', () => {
    const listing = property();
    expect(propertiesPolicy.canSeeOwner({ kind: 'agency' }, listing)).toBe(
      true,
    );
    expect(
      propertiesPolicy.canSeeOwner(
        { kind: 'agent', agentProfileId: 'profile-1' },
        listing,
      ),
    ).toBe(true);
    expect(
      propertiesPolicy.canSeeOwner(
        { kind: 'agent', agentProfileId: 'profile-2' },
        listing,
      ),
    ).toBe(false);
  });

  describe('publishing', () => {
    it('publishes a complete draft', () => {
      expect(publishProblems(property())).toEqual([]);
      expect(
        codeOf(() =>
          propertiesPolicy.assertTransition(property(), S.AVAILABLE),
        ),
      ).toBeUndefined();
    });

    it('lists every missing requirement', () => {
      const fields = publishProblems(
        property({ district: null, addressLine: ' ', images: [] }),
      ).map((problem) => problem.field);
      expect(fields).toEqual(['addressLine', 'district', 'photos']);
    });

    it('needs a cover photo', () => {
      expect(publishProblems(property({ images: [image('i1')] }))).toEqual([
        { field: 'photos', message: 'Choose a cover photo.' },
      ]);
    });

    it('refuses to publish an incomplete draft', () => {
      expect(
        codeOf(() =>
          propertiesPolicy.assertTransition(
            property({ images: [] }),
            S.AVAILABLE,
          ),
        ),
      ).toBe(PropertyErrorCode.NOT_PUBLISHABLE);
    });

    it('keeps a live listing publishable after an edit, but not a withdrawn one', () => {
      const incomplete = { district: null };
      expect(
        codeOf(() =>
          propertiesPolicy.assertStillPublishable(
            property({ ...incomplete, status: S.RESERVED }),
          ),
        ),
      ).toBe(PropertyErrorCode.NOT_PUBLISHABLE);
      expect(
        codeOf(() =>
          propertiesPolicy.assertStillPublishable(
            property({ ...incomplete, status: S.WITHDRAWN }),
          ),
        ),
      ).toBeUndefined();
    });
  });

  it.each([S.SOLD, S.RENTED])('never moves to %s by hand', (to) => {
    expect(
      codeOf(() =>
        propertiesPolicy.assertTransition(
          property({ status: S.UNDER_OFFER }),
          to,
        ),
      ),
    ).toBe(PropertyErrorCode.INVALID_STATUS_TRANSITION);
  });

  it.each([S.SOLD, S.RENTED])('treats %s as read-only', (status) => {
    expect(codeOf(() => propertiesPolicy.assertEditable(status))).toBe(
      PropertyErrorCode.READ_ONLY,
    );
  });

  it('deletes only drafts without viewings', () => {
    expect(
      codeOf(() => propertiesPolicy.assertCanDelete(S.DRAFT, 0)),
    ).toBeUndefined();
    expect(codeOf(() => propertiesPolicy.assertCanDelete(S.DRAFT, 1))).toBe(
      PropertyErrorCode.CANNOT_DELETE,
    );
    expect(codeOf(() => propertiesPolicy.assertCanDelete(S.WITHDRAWN, 0))).toBe(
      PropertyErrorCode.CANNOT_DELETE,
    );
  });

  it('allows 20 photos, not 21', () => {
    expect(
      codeOf(() => propertiesPolicy.assertCanAddPhoto(19)),
    ).toBeUndefined();
    expect(codeOf(() => propertiesPolicy.assertCanAddPhoto(20))).toBe(
      PropertyErrorCode.PHOTO_LIMIT,
    );
  });

  it('keeps the last photo of a listing that is not a draft', () => {
    expect(
      codeOf(() => propertiesPolicy.assertCanRemovePhoto(S.DRAFT, 1)),
    ).toBeUndefined();
    expect(
      codeOf(() => propertiesPolicy.assertCanRemovePhoto(S.WITHDRAWN, 1)),
    ).toBe(PropertyErrorCode.PHOTO_REQUIRED);
    expect(
      codeOf(() => propertiesPolicy.assertCanRemovePhoto(S.AVAILABLE, 2)),
    ).toBeUndefined();
  });

  it('accepts a reorder only with every photo exactly once', () => {
    const images = [image('a'), image('b')];
    const order = (ids: string[]) =>
      codeOf(() => propertiesPolicy.assertCompleteOrder(images, ids));
    expect(order(['b', 'a'])).toBeUndefined();
    expect(order(['a'])).toBe(PropertyErrorCode.PHOTO_ORDER_INVALID);
    expect(order(['a', 'a'])).toBe(PropertyErrorCode.PHOTO_ORDER_INVALID);
    expect(order(['a', 'c'])).toBe(PropertyErrorCode.PHOTO_ORDER_INVALID);
  });
});

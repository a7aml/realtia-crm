import { DocumentType } from '../../generated/prisma/client.js';
import { toOwnerDto } from './documents.service.js';
import type { DocumentRow } from './documents.types.js';

const row = (overrides: Partial<DocumentRow>): DocumentRow => ({
  id: 'd1',
  type: DocumentType.CONTRACT,
  fileName: 'signed.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 10,
  storageKey: 'realtia/test/contracts/x/signed.pdf',
  contractFile: true,
  createdAt: new Date('2026-12-01T00:00:00Z'),
  deletedAt: null,
  uploadedById: 'agent-user',
  uploaderFirstName: 'Sarah',
  uploaderLastName: 'Lim',
  uploaderIsClient: false,
  recordType: 'DEAL',
  recordId: 'deal-1',
  recordLabel: 'Marina loft · Clara Lee',
  recordAgentProfileId: 'profile-1',
  recordAgentUserId: 'agent-user',
  recordAgentFirstName: 'Sarah',
  recordAgentLastName: 'Lim',
  recordDeleted: false,
  sharedListing: false,
  listingAgentId: null,
  propertyTitle: 'Marina loft',
  ...overrides,
});

describe('toOwnerDto (owner-portal.md §1–2)', () => {
  it('names the property, never the deal label with the buyer', () => {
    const dto = toOwnerDto(row({}), 'owner-user');
    expect(dto).toMatchObject({
      propertyId: null,
      propertyTitle: 'Marina loft',
      byYou: false,
      contractFile: true,
    });
    expect(JSON.stringify(dto)).not.toContain('Clara');
  });

  it('marks their own uploads and their record files', () => {
    const dto = toOwnerDto(
      row({
        type: DocumentType.IDENTITY,
        contractFile: false,
        recordType: 'OWNER',
        recordId: 'owner-1',
        uploadedById: 'owner-user',
        propertyTitle: null,
      }),
      'owner-user',
    );
    expect(dto).toMatchObject({
      byYou: true,
      propertyId: null,
      propertyTitle: null,
    });
    const onProperty = toOwnerDto(
      row({
        type: DocumentType.TITLE_DEED,
        contractFile: false,
        recordType: 'PROPERTY',
        recordId: 'p1',
      }),
      'owner-user',
    );
    expect(onProperty.propertyId).toBe('p1');
  });
});

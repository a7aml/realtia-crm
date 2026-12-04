import { DocumentType } from '../../generated/prisma/client.js';
import { documentsPolicy, type Viewer } from './documents.policy.js';
import { displayName } from './documents.service.js';
import type { DocumentRow } from './documents.types.js';

const DAY_MS = 86_400_000;
const admin: Viewer = { userId: 'admin', scope: { kind: 'agency' } };
const agentA: Viewer = {
  userId: 'user-a',
  scope: { kind: 'agent', agentProfileId: 'profile-a' },
};
const agentB: Viewer = {
  userId: 'user-b',
  scope: { kind: 'agent', agentProfileId: 'profile-b' },
};

function doc(overrides: Partial<DocumentRow> = {}): DocumentRow {
  return {
    id: 'doc',
    type: DocumentType.FLOOR_PLAN,
    fileName: 'plan.pdf',
    mimeType: 'application/pdf',
    sizeBytes: 100,
    storageKey: 'realtia/documents/property/p/x.pdf',
    contractFile: false,
    createdAt: new Date(),
    deletedAt: null,
    uploadedById: 'user-a',
    uploaderFirstName: 'A',
    uploaderLastName: 'Agent',
    uploaderIsClient: false,
    recordType: 'PROPERTY',
    recordId: 'p',
    recordLabel: 'A listing',
    recordAgentProfileId: 'profile-a',
    recordAgentUserId: 'user-a',
    recordAgentFirstName: 'A',
    recordAgentLastName: 'Agent',
    recordDeleted: false,
    sharedListing: true,
    listingAgentId: null,
    propertyTitle: null,
    ...overrides,
  };
}

describe('documentsPolicy', () => {
  it('shows the record agent and admins everything', () => {
    const identity = doc({ type: DocumentType.IDENTITY, contractFile: true });
    expect(documentsPolicy.canSee(agentA, identity)).toBe(true);
    expect(documentsPolicy.canSee(admin, identity)).toBe(true);
  });

  it('shows other agents only non-sensitive files of records they read', () => {
    expect(documentsPolicy.canSee(agentB, doc())).toBe(true);
    for (const type of [
      DocumentType.IDENTITY,
      DocumentType.TITLE_DEED,
      DocumentType.FINANCIAL,
    ]) {
      expect(documentsPolicy.canSee(agentB, doc({ type }))).toBe(false);
    }
    // Not a shared listing (e.g. a draft): nothing at all.
    expect(documentsPolicy.canSee(agentB, doc({ sharedListing: false }))).toBe(
      false,
    );
  });

  it('lets the listing agent see a deal’s files, but not the signed contract', () => {
    const onDeal = doc({
      recordType: 'DEAL',
      recordAgentProfileId: 'profile-a',
      listingAgentId: 'profile-b',
      sharedListing: false,
    });
    expect(documentsPolicy.canSee(agentB, onDeal)).toBe(true);
    expect(
      documentsPolicy.canSee(agentB, { ...onDeal, contractFile: true }),
    ).toBe(false);
    expect(
      documentsPolicy.canSee(
        { userId: 'c', scope: { kind: 'agent', agentProfileId: 'profile-c' } },
        onDeal,
      ),
    ).toBe(false);
  });

  it('lets agents edit only their own uploads on their own records', () => {
    expect(documentsPolicy.canEdit(agentA, doc())).toBe(true);
    expect(
      documentsPolicy.canEdit(agentA, doc({ uploadedById: 'admin' })),
    ).toBe(false);
    expect(
      documentsPolicy.canEdit(agentB, doc({ uploadedById: 'user-b' })),
    ).toBe(false);
    expect(documentsPolicy.canEdit(admin, doc())).toBe(true);
    expect(documentsPolicy.canEdit(admin, doc({ contractFile: true }))).toBe(
      false,
    );
  });

  it('restores within 30 days, for admins, while the record exists', () => {
    const now = new Date();
    const deleted = doc({ deletedAt: new Date(now.getTime() - 29 * DAY_MS) });
    expect(documentsPolicy.canRestore(admin, deleted, now)).toBe(true);
    expect(documentsPolicy.canRestore(agentA, deleted, now)).toBe(false);
    expect(
      documentsPolicy.canRestore(
        admin,
        { ...deleted, deletedAt: new Date(now.getTime() - 31 * DAY_MS) },
        now,
      ),
    ).toBe(false);
    expect(
      documentsPolicy.canRestore(
        admin,
        { ...deleted, recordDeleted: true },
        now,
      ),
    ).toBe(false);
  });

  it('audits downloads of sensitive files and signed contracts only', () => {
    expect(documentsPolicy.auditsDownload(doc())).toBe(false);
    expect(
      documentsPolicy.auditsDownload(doc({ type: DocumentType.FINANCIAL })),
    ).toBe(true);
    expect(documentsPolicy.auditsDownload(doc({ contractFile: true }))).toBe(
      true,
    );
  });
});

describe('displayName', () => {
  it('keeps the real extension, once', () => {
    expect(displayName('passport.pdf', 'pdf')).toBe('passport.pdf');
    expect(displayName('passport', 'pdf')).toBe('passport.pdf');
    expect(displayName('scan.PNG', 'png')).toBe('scan.png');
    expect(displayName('photo.jpeg', 'jpg')).toBe('photo.jpg');
    // A renamed fake keeps the extension of what it really is.
    expect(displayName('invoice.pdf', 'png')).toBe('invoice.pdf.png');
  });

  it('replaces unsafe characters and keeps names short', () => {
    expect(displayName('a/b\\c<d>.pdf', 'pdf')).toBe('a_b_c_d_.pdf');
    expect(displayName('房屋 合同.pdf', 'pdf')).toBe('房屋 合同.pdf');
    expect(displayName('x'.repeat(300), 'pdf')).toHaveLength(120);
    expect(displayName('   ', 'pdf')).toBe('document.pdf');
  });
});

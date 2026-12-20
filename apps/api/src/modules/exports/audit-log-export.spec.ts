import { AuditSource } from '../../generated/prisma/client.js';
import type { AuditEntryDto } from '../audit-log/dto/audit-log.dto.js';
import { csvHeader, csvRows } from './csv.js';
import { AUDIT_LOG_COLUMNS, auditLogCells } from './export-builder.service.js';

const entry = (over: Partial<AuditEntryDto> = {}): AuditEntryDto => ({
  id: 'a1',
  createdAt: '2026-11-30T02:00:00.000Z',
  actor: { id: 'u1', name: 'Maya Chen', role: 'ADMIN' },
  action: 'client.updated',
  entityType: 'Client',
  entityId: 'c1',
  record: { name: 'Tan, Wei', exists: true, dealId: null },
  before: { phone: '+6590000001' },
  after: { phone: '=HYPERLINK("x")' },
  ipAddress: '10.0.0.1',
  requestId: 'req-1',
  source: AuditSource.USER,
  ...over,
});

describe('audit log CSV (audit-log.md §6)', () => {
  it('writes the columns in order', () => {
    expect(csvHeader(AUDIT_LOG_COLUMNS)).toBe(
      'Time,Actor,Actor role,Action,Record type,Record id,Record,IP address,Request id,Source,Before,After\r\n',
    );
  });

  it('writes one row with JSON changes, quoted and in Singapore time', () => {
    const line = csvRows(
      [auditLogCells(entry())],
      AUDIT_LOG_COLUMNS,
      'Asia/Singapore',
    );
    expect(line).toBe(
      '2026-11-30T10:00:00+08:00,Maya Chen,ADMIN,client.updated,Client,c1,"Tan, Wei",10.0.0.1,req-1,User,' +
        '"{""phone"":""+6590000001""}","{""phone"":""=HYPERLINK(\\""x\\"")""}"\r\n',
    );
  });

  it('names the system and leaves missing values empty', () => {
    const line = csvRows(
      [
        auditLogCells(
          entry({
            actor: null,
            record: null,
            entityId: null,
            before: null,
            after: null,
          }),
        ),
      ],
      AUDIT_LOG_COLUMNS,
      'Asia/Singapore',
    );
    expect(line).toBe(
      '2026-11-30T10:00:00+08:00,System,,client.updated,Client,,,10.0.0.1,req-1,User,,\r\n',
    );
  });

  it('names actions taken via the AI assistant', () => {
    const cells = auditLogCells(entry({ source: AuditSource.AI_ASSISTANT }));
    expect(cells.source).toBe('AI assistant');
    expect(cells.actor).toBe('Maya Chen');
  });

  it('escapes a value that would start a formula', () => {
    const line = csvRows(
      [auditLogCells(entry({ actor: { id: 'u', name: '=evil', role: '+x' } }))],
      AUDIT_LOG_COLUMNS,
      'UTC',
    );
    expect(line).toContain(",'=evil,'+x,");
  });
});

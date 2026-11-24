import type { IncomingMessage, ServerResponse } from 'node:http';
import { resolveRequestId } from './request-id.js';

function buildRequest(requestId?: string): IncomingMessage {
  return {
    headers: requestId ? { 'x-request-id': requestId } : {},
  } as IncomingMessage;
}

function buildResponse(): ServerResponse {
  return { setHeader: vi.fn() } as unknown as ServerResponse;
}

describe('resolveRequestId', () => {
  it('reuses a safe incoming id and echoes it', () => {
    const response = buildResponse();

    expect(resolveRequestId(buildRequest('abc-123'), response)).toBe('abc-123');
    expect(response.setHeader).toHaveBeenCalledWith('X-Request-Id', 'abc-123');
  });

  it('replaces an unsafe incoming id with a UUID', () => {
    const requestId = resolveRequestId(
      buildRequest('bad\nid'),
      buildResponse(),
    );

    expect(requestId).toMatch(/^[0-9a-f-]{36}$/);
  });
});

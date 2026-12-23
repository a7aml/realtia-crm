import type { AppConfigService } from '../../config/app-config.service.js';
import { AiFailure, AiServiceError, type AiTurnRequest } from './ai.service.js';
import { HttpAiService } from './http-ai.service.js';

const config = {
  aiService: {
    url: 'http://ai.internal:8000',
    token: 't'.repeat(32),
    timeoutMs: 1_000,
  },
} as unknown as AppConfigService;

const REQUEST: AiTurnRequest = {
  localNow: '2026-12-20T10:00:00',
  timeZone: 'Asia/Singapore',
  messages: [{ role: 'user', content: 'What is on today?' }],
  tools: [],
};

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('HttpAiService', () => {
  let fetchMock: ReturnType<typeof vi.fn>;
  const service = new HttpAiService(config);

  beforeEach(() => {
    fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
  });
  afterEach(() => vi.unstubAllGlobals());

  const failureOf = async () => {
    const error: unknown = await service
      .turn(REQUEST, 'req-1')
      .catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(AiServiceError);
    return (error as AiServiceError).failure;
  };

  it('sends the turn with the token and request id, in the service shape', async () => {
    fetchMock.mockResolvedValue(json(200, { type: 'reply', text: 'Hi' }));

    await expect(service.turn(REQUEST, 'req-1')).resolves.toEqual({
      type: 'reply',
      text: 'Hi',
    });

    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe('http://ai.internal:8000/v1/turns');
    expect(init.headers).toMatchObject({
      'X-Service-Token': 't'.repeat(32),
      'X-Request-Id': 'req-1',
    });
    expect(JSON.parse(init.body as string)).toEqual({
      context: {
        local_now: '2026-12-20T10:00:00',
        time_zone: 'Asia/Singapore',
      },
      messages: REQUEST.messages,
      tools: [],
    });
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it('returns one checked tool call', async () => {
    const calls = [{ id: 'c1', name: 'get_my_day', arguments: {} }];
    fetchMock.mockResolvedValue(json(200, { type: 'tool_calls', calls }));
    await expect(service.turn(REQUEST, null)).resolves.toEqual({
      type: 'tool_calls',
      calls,
    });
  });

  it.each([
    { type: 'tool_calls', calls: [] },
    {
      type: 'tool_calls',
      calls: [
        { id: 'a', name: 'x', arguments: {} },
        { id: 'b', name: 'y', arguments: {} },
      ],
    },
    {
      type: 'tool_calls',
      calls: [{ id: 'a', name: 'DROP TABLE', arguments: {} }],
    },
    { type: 'reply', text: '' },
    { type: 'reply', text: 'hi', extra: true },
    { type: 'something' },
    null,
  ])('refuses a malformed answer %j', async (body) => {
    fetchMock.mockResolvedValue(json(200, body));
    expect(await failureOf()).toBe(AiFailure.INVALID_OUTPUT);
  });

  it('maps the service errors', async () => {
    fetchMock.mockResolvedValue(json(502, { code: 'AI_INVALID_OUTPUT' }));
    expect(await failureOf()).toBe(AiFailure.INVALID_OUTPUT);
    fetchMock.mockResolvedValue(json(502, { code: 'AI_PROVIDER_ERROR' }));
    expect(await failureOf()).toBe(AiFailure.UNAVAILABLE);
    fetchMock.mockResolvedValue(json(504, { code: 'AI_PROVIDER_TIMEOUT' }));
    expect(await failureOf()).toBe(AiFailure.UNAVAILABLE);
    fetchMock.mockResolvedValue(json(401, { code: 'COMMON_UNAUTHORIZED' }));
    expect(await failureOf()).toBe(AiFailure.UNAVAILABLE);
  });

  it('sends a clip as raw bytes and returns its checked text', async () => {
    fetchMock.mockResolvedValue(json(200, { text: 'Call the bank' }));
    const clip = Buffer.from([0x1a, 0x45, 0xdf, 0xa3, 1, 2]);

    await expect(service.transcribe(clip, 'req-2')).resolves.toBe(
      'Call the bank',
    );
    const [url, init] = fetchMock.mock.calls[0] as [URL, RequestInit];
    expect(url.toString()).toBe('http://ai.internal:8000/v1/transcriptions');
    expect(init.headers).toMatchObject({
      'Content-Type': 'application/octet-stream',
      'X-Service-Token': 't'.repeat(32),
      'X-Request-Id': 'req-2',
    });
    expect(Buffer.from(init.body as Uint8Array).equals(clip)).toBe(true);
  });

  it('treats a failed or malformed transcription as a failure', async () => {
    const clip = Buffer.from('x');
    fetchMock.mockResolvedValue(json(502, { code: 'AI_PROVIDER_ERROR' }));
    await expect(service.transcribe(clip, null)).rejects.toBeInstanceOf(
      AiServiceError,
    );
    fetchMock.mockResolvedValue(json(200, { words: 'nope' }));
    await expect(service.transcribe(clip, null)).rejects.toBeInstanceOf(
      AiServiceError,
    );
  });

  it('treats a network failure or timeout as unavailable', async () => {
    fetchMock.mockRejectedValue(new DOMException('timed out', 'TimeoutError'));
    expect(await failureOf()).toBe(AiFailure.UNAVAILABLE);
  });
});

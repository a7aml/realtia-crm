import request from 'supertest';
import type TestAgent from 'supertest/lib/agent.js';
import type { App } from 'supertest/types.js';

const CSRF_HEADER = 'x-csrf-token';

/** A cookie-keeping client that behaves like the web app (sends CSRF header). */
export class TestBrowser {
  private readonly agent: TestAgent;
  private csrfToken = '';

  constructor(server: App) {
    this.agent = request.agent(server);
  }

  async init(): Promise<this> {
    const response = await this.agent.get('/api/auth/csrf').expect(200);
    this.csrfToken = (response.body as { csrfToken: string }).csrfToken;
    return this;
  }

  get(path: string) {
    return this.agent.get(path);
  }

  post(path: string, body?: object) {
    return this.agent.post(path).set(CSRF_HEADER, this.csrfToken).send(body);
  }

  put(path: string, body?: object) {
    return this.agent.put(path).set(CSRF_HEADER, this.csrfToken).send(body);
  }

  patch(path: string, body?: object) {
    return this.agent.patch(path).set(CSRF_HEADER, this.csrfToken).send(body);
  }

  delete(path: string, body?: object) {
    const call = this.agent.delete(path).set(CSRF_HEADER, this.csrfToken);
    return body ? call.send(body) : call;
  }

  /** A multipart upload of one file in the field `field`. */
  upload(path: string, field: string, file: Buffer, fileName: string) {
    return this.agent
      .post(path)
      .set(CSRF_HEADER, this.csrfToken)
      .attach(field, file, fileName);
  }

  /** A multipart upload of one file with extra form fields. */
  uploadWith(
    path: string,
    file: Buffer,
    fileName: string,
    fields: Record<string, string>,
  ) {
    let call = this.agent.post(path).set(CSRF_HEADER, this.csrfToken);
    for (const [name, value] of Object.entries(fields)) {
      call = call.field(name, value);
    }
    return call.attach('file', file, fileName);
  }

  signIn(email: string, password: string, path = '/api/auth/sign-in') {
    return this.post(path, { email, password });
  }
}

/** The value of a cookie set by a response, or undefined. */
export function cookieFrom(
  response: request.Response,
  name: string,
): string | undefined {
  const header = response.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(header) ? (header as string[]) : [];
  const cookie = cookies.find((value) => value.startsWith(`${name}=`));
  return cookie?.split(';')[0]?.slice(name.length + 1) || undefined;
}

/** The full Set-Cookie line for a cookie (to check its attributes). */
export function setCookieLine(
  response: request.Response,
  name: string,
): string | undefined {
  const header = response.headers['set-cookie'] as unknown;
  const cookies = Array.isArray(header) ? (header as string[]) : [];
  return cookies.find((value) => value.startsWith(`${name}=`));
}

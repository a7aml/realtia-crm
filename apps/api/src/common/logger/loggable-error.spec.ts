import { Prisma } from '../../generated/prisma/client.js';
import { toLoggableError } from './loggable-error.js';

const PRISMA_MESSAGE = `
Invalid \`prisma.user.create()\` invocation:

{
  data: {
    email: "x@example.com",
    password: "SECRET-PLAIN-PASSWORD",
    ~~~~~~~~
    passwordHash: "HASH-VALUE"
  }
}

Unknown argument \`password\`. Available options are marked with ?.`;

describe('toLoggableError', () => {
  it('drops the argument values from Prisma errors', () => {
    const error = new Prisma.PrismaClientValidationError(PRISMA_MESSAGE, {
      clientVersion: 'test',
    });

    const loggable = JSON.stringify(toLoggableError(error));

    expect(loggable).not.toContain('SECRET-PLAIN-PASSWORD');
    expect(loggable).not.toContain('HASH-VALUE');
    expect(loggable).not.toContain('x@example.com');
    expect(loggable).toContain('Invalid `prisma.user.create()` invocation');
    expect(loggable).toContain('Unknown argument `password`');
  });

  it('keeps the code of known Prisma request errors', () => {
    const error = new Prisma.PrismaClientKnownRequestError(
      'Unique constraint failed on the fields: (`email`)',
      { code: 'P2002', clientVersion: 'test' },
    );

    expect(toLoggableError(error)).toMatchObject({
      type: 'PrismaClientKnownRequestError',
      code: 'P2002',
    });
  });

  it('leaves other errors unchanged', () => {
    const error = new Error('boom');

    expect(toLoggableError(error)).toBe(error);
  });
});

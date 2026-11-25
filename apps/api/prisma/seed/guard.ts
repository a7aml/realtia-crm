const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/**
 * The seed wipes every table first, so it only ever runs against a local
 * database and never in production (database rules §7).
 */
export function assertSafeToSeed(
  connectionString: string,
  nodeEnv: string | undefined,
): void {
  if (nodeEnv === 'production') {
    throw new Error('Refusing to seed: NODE_ENV is "production".');
  }
  const { hostname } = new URL(connectionString);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(
      `Refusing to seed a non-local database (host "${hostname}").`,
    );
  }
}

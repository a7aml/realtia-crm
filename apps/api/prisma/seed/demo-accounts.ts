/**
 * Demo login accounts (local development only). Listed in the README.
 * Every account uses DEMO_PASSWORD.
 */
export const DEMO_PASSWORD = 'Realtia-demo-2026!';

export const DEMO_ACCOUNTS = {
  admin: 'admin@realtia.test',
  agents: [
    'sarah.lim@realtia.test',
    'daniel.tan@realtia.test',
    'aisha.rahman@realtia.test',
    'marcus.ng@realtia.test',
    'priya.raman@realtia.test',
    // Suspended: cannot sign in (shows the suspended state in the admin UI).
    'jason.teo@realtia.test',
  ],
  client: 'client@realtia.test',
  owner: 'owner@realtia.test',
} as const;

export type Role = 'admin' | 'auditor' | 'technician';

export const API_BASE_URL = (
  process.env.API_BASE_URL ||
  process.env.VITE_API_BASE_URL ||
  'http://127.0.0.1:8000'
).replace(/\/+$/, '');

const DEFAULT_USERNAMES: Record<Role, string> = {
  admin: 'demo_admin',
  auditor: 'demo_auditor',
  technician: 'demo_technician',
};

/** Credentials always come from EVAL_* env vars; nothing is hardcoded. */
export function credentials(role: Role): { username: string; password: string } {
  const prefix = `EVAL_${role.toUpperCase()}`;
  const password = process.env[`${prefix}_PASSWORD`];
  if (!password) throw new Error(`${prefix}_PASSWORD is not set. See TESTING.md.`);
  return { username: process.env[`${prefix}_USERNAME`] || DEFAULT_USERNAMES[role], password };
}

export const storageStatePath = (role: Role) => `playwright/.auth/${role}.json`;

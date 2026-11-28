import { request as playwrightRequest, test as base, expect, type APIRequestContext, type Page } from '@playwright/test';

import { API_BASE_URL, credentials, storageStatePath, type Role } from './env';

export { expect };

interface Cell {
  code: string;
  kind: 'transfer' | 'storage';
  occupied: boolean;
  pallet: { id: number; pallet_number: string } | null;
}

let seq = 0;
/** Unique, valid pallet data for this run, e.g. E2E-M3X9K2-1. */
export function uniquePallet() {
  seq += 1;
  const stamp = Date.now().toString(36).toUpperCase();
  return {
    pallet_number: `E2E-${stamp}-${seq}`,
    barcode: `E2E${Date.now()}${seq}`,
    item_name: `E2E test item ${seq}`,
    quantity: 7 * seq,
  };
}

// One API login per role per worker. Access tokens live 15 minutes, far longer than the suite,
// and this keeps the suite well under the API's login rate limit (30/min).
const tokenCache = new Map<Role, Promise<string>>();

function accessToken(role: Role): Promise<string> {
  let token = tokenCache.get(role);
  if (!token) {
    token = (async () => {
      const anon = await playwrightRequest.newContext({ baseURL: API_BASE_URL });
      const res = await anon.post('/api/auth/login/', { data: credentials(role) });
      expect(res.status(), `API login as ${role}`).toBe(200);
      const { access } = (await res.json()) as { access: string };
      await anon.dispose();
      return access;
    })();
    tokenCache.set(role, token);
  }
  return token;
}

/** API client authenticated as a role: arranges data, verifies results and cleans up. */
export class Api {
  constructor(
    readonly ctx: APIRequestContext,
    private readonly loaded: number[] = [],
  ) {}

  static async as(role: Role): Promise<Api> {
    const access = await accessToken(role);
    const ctx = await playwrightRequest.newContext({
      baseURL: API_BASE_URL,
      extraHTTPHeaders: { Authorization: `Bearer ${access}` },
    });
    return new Api(ctx);
  }

  async cells(): Promise<Cell[]> {
    const res = await this.ctx.get('/api/warehouse/');
    expect(res.ok()).toBeTruthy();
    return ((await res.json()) as { cells: Cell[] }).cells;
  }

  async cell(code: string): Promise<Cell> {
    const cell = (await this.cells()).find((c) => c.code === code);
    if (!cell) throw new Error(`No cell ${code}`);
    return cell;
  }

  async freeLocations(count = 1): Promise<string[]> {
    const free = (await this.cells()).filter((c) => c.kind === 'storage' && !c.occupied).map((c) => c.code);
    expect(free.length, 'tests need free storage locations').toBeGreaterThanOrEqual(count);
    // Use the last free cells, so tests rarely collide with someone using the demo by hand.
    return free.slice(-count);
  }

  async load(location: string, pallet = uniquePallet()) {
    const res = await this.ctx.post('/api/pallets/load/', { data: { ...pallet, location } });
    expect(res.status(), await res.text()).toBe(201);
    const body = (await res.json()) as { id: number; pallet_number: string; location: string };
    this.loaded.push(body.id);
    return body;
  }

  /** Register a pallet created through the UI so cleanup removes it too. */
  async trackByNumber(palletNumber: string) {
    const res = await this.ctx.get(`/api/pallets/?status=in_stock&q=${encodeURIComponent(palletNumber)}`);
    for (const p of (await res.json()) as { id: number }[]) this.loaded.push(p.id);
  }

  /** Unload everything this test loaded that is still in stock. */
  async cleanup() {
    for (const id of this.loaded.splice(0)) {
      const res = await this.ctx.get(`/api/pallets/${id}/`);
      if (!res.ok()) continue;
      const pallet = (await res.json()) as { status: string; location: string };
      if (pallet.status === 'in_stock') {
        await this.ctx.post(`/api/locations/${pallet.location}/unload/`, { data: { expected_pallet_id: id } });
      }
    }
  }
}

export const test = base.extend<{ techApi: Api }>({
  // Technician API client. Anything loaded or tracked through it is unloaded after the test.
  techApi: async ({}, use) => {
    const api = await Api.as('technician');
    await use(api);
    await api.cleanup();
    await api.ctx.dispose();
  },
});

export const asRole = (role: Role) => ({ storageState: storageStatePath(role) });

export function cellButton(page: Page, code: string) {
  return page.getByTestId(`cell-${code}`);
}

/** Fill the Load dialog's text fields (location is chosen by the caller). */
export async function fillLoadForm(
  page: Page,
  values: { pallet_number: string; barcode: string; item_name: string; quantity: number | string },
) {
  const dialog = page.getByRole('dialog', { name: 'Load pallet' });
  await dialog.getByLabel('Pallet number').fill(values.pallet_number);
  await dialog.getByLabel('Barcode').fill(values.barcode);
  await dialog.getByLabel('Item / product name').fill(values.item_name);
  await dialog.getByLabel('Quantity').fill(String(values.quantity));
  return dialog;
}

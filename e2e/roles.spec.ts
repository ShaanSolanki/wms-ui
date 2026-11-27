import { Api, asRole, cellButton, expect, test, uniquePallet } from './fixtures';

test.describe('Auditor is read-only', () => {
  test.use(asRole('auditor'));

  test('sees pallet details but no stock controls, and the API refuses writes', async ({ page, techApi }) => {
    const [code] = await techApi.freeLocations(1);
    const loaded = await techApi.load(code!);
    await page.goto('/map');

    await expect(page.getByRole('button', { name: 'Load pallet' })).toHaveCount(0);
    await cellButton(page, code!).click();
    const drawer = page.getByRole('region', { name: `Location ${code}` });
    await expect(drawer.getByTestId('pallet-details')).toContainText(loaded.pallet_number);
    await expect(drawer.getByRole('button', { name: /unload/i })).toHaveCount(0);

    // Hiding buttons is not security: a direct request with the auditor's token gets 403.
    const auditor = await Api.as('auditor');
    const load = await auditor.ctx.post('/api/pallets/load/', { data: { ...uniquePallet(), location: 'E5' } });
    expect(load.status()).toBe(403);
    const unload = await auditor.ctx.post(`/api/locations/${code}/unload/`, { data: { expected_pallet_id: loaded.id } });
    expect(unload.status()).toBe(403);
    expect((await techApi.cell(code!)).pallet?.id).toBe(loaded.id);
    await auditor.ctx.dispose();
  });

  test('can open the dashboard but not user administration', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page.getByRole('heading', { name: 'Dashboard', level: 1 })).toBeVisible();
    await expect(page.getByRole('link', { name: 'Users' })).toHaveCount(0);
    await page.goto('/users');
    await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible();
  });
});

test.describe('Technician cannot reach admin or auditor pages', () => {
  test.use(asRole('technician'));

  test('Users and Dashboard are hidden, blocked in the UI and 403 from the API', async ({ page, techApi }) => {
    await page.goto('/map');
    const nav = page.getByRole('navigation', { name: 'Main navigation' });
    await expect(nav.getByRole('link', { name: 'Warehouse map' })).toBeVisible();
    await expect(nav.getByRole('link', { name: 'Dashboard' })).toHaveCount(0);
    await expect(nav.getByRole('link', { name: 'Users' })).toHaveCount(0);

    for (const path of ['/users', '/dashboard']) {
      await page.goto(path);
      await expect(page.getByRole('heading', { name: "You don't have access to this page" })).toBeVisible();
    }

    for (const path of ['/api/users/', '/api/dashboard/summary/', '/api/movements/']) {
      expect((await techApi.ctx.get(path)).status(), path).toBe(403);
    }
  });
});

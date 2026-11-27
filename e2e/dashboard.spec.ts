import { Api, asRole, expect, test } from './fixtures';

test.describe('Auditor dashboard and shuttle', () => {
  test.use(asRole('auditor'));

  test('dashboard counts match the map and the chart covers 7 days', async ({ page, techApi }) => {
    // Arrange: make sure at least one pallet we know about is in stock.
    const [code] = await techApi.freeLocations(1);
    const loaded = await techApi.load(code!);

    const auditor = await Api.as('auditor');
    const map = (await (await auditor.ctx.get('/api/warehouse/')).json()) as { occupied: number; free: number };
    await auditor.ctx.dispose();

    await page.goto('/dashboard');
    await expect(page.getByTestId('stat-occupied')).toHaveText(String(map.occupied));
    await expect(page.getByTestId('stat-free')).toHaveText(String(map.free));
    await expect(page.getByTestId('stat-utilisation')).toHaveText(`${Math.round((1000 * map.occupied) / 24) / 10}%`);

    // 7 days, each column sums to 24, and the last day equals the live map.
    const table = page.getByTestId('history-table');
    await expect(table.getByRole('columnheader')).toHaveCount(8); // "Day" + 7 days
    const occupied = await table.getByRole('row').nth(1).getByRole('cell').allInnerTexts();
    const free = await table.getByRole('row').nth(2).getByRole('cell').allInnerTexts();
    expect(occupied).toHaveLength(7);
    occupied.forEach((value, i) => expect(Number(value) + Number(free[i])).toBe(24));
    expect(Number(occupied.at(-1))).toBe(map.occupied);
    await expect(page.getByTestId('history-chart').locator('.recharts-bar-rectangle')).toHaveCount(14);
    await expect(page.getByTestId('history-definition')).toContainText('end of that day');

    // The searchable stock table finds the pallet we loaded.
    await page.getByLabel('Search pallets').fill(loaded.pallet_number);
    const rows = page.getByTestId('pallet-table').getByRole('row');
    await expect(rows).toHaveCount(2); // header + 1
    await expect(rows.nth(1)).toContainText(code!);
    await expect(page.getByTestId('activity')).toContainText(loaded.pallet_number);
  });

  test('shuttle page shows identifier, status and battery from the API', async ({ page }) => {
    const auditor = await Api.as('auditor');
    const shuttle = (await (await auditor.ctx.get('/api/shuttle/')).json()) as {
      identifier: string;
      status: string;
      battery_percent: number;
    };
    await auditor.ctx.dispose();

    await page.goto('/shuttle');
    await expect(page.getByTestId('shuttle-identifier')).toHaveText(shuttle.identifier);
    await expect(page.getByTestId('shuttle-status')).toHaveText(new RegExp(shuttle.status, 'i'));
    await expect(page.getByTestId('shuttle-battery')).toHaveText(`${shuttle.battery_percent}%`);
  });
});

test.describe('Session handling', () => {
  test('signed-out users are sent to the login page', async ({ page }) => {
    await page.goto('/dashboard');
    await expect(page).toHaveURL(/\/login$/);
    await expect(page.getByRole('button', { name: 'Sign in' })).toBeVisible();
  });
});

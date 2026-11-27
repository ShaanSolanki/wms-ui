import { asRole, cellButton, expect, test } from './fixtures';

test.use(asRole('technician'));

test('map is usable on a phone and the details sheet opens', async ({ page, techApi }) => {
  const [code] = await techApi.freeLocations(1);
  const loaded = await techApi.load(code!);
  await page.goto('/map');

  // All 25 cells fit the screen: no horizontal scrolling, every cell visible and tappable size.
  await expect(page.getByTestId(/^cell-/)).toHaveCount(25);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  const box = await cellButton(page, 'E5').boundingBox();
  expect(box!.width).toBeGreaterThanOrEqual(44);
  expect(box!.x + box!.width).toBeLessThanOrEqual(page.viewportSize()!.width);

  // Navigation collapses behind the burger menu.
  // (The collapsed navbar is translated off-screen, so check the viewport, not visibility.)
  await expect(page.getByRole('link', { name: 'Shuttle' })).not.toBeInViewport();
  await page.getByRole('button', { name: 'Toggle navigation' }).click();
  await expect(page.getByRole('link', { name: 'Shuttle' })).toBeInViewport();
  await page.getByRole('button', { name: 'Toggle navigation' }).click();

  // Tapping an occupied cell opens the bottom sheet with its pallet.
  await cellButton(page, code!).tap();
  const sheet = page.getByRole('region', { name: `Location ${code}` });
  await expect(sheet.getByTestId('pallet-details')).toContainText(loaded.pallet_number);
  await expect(sheet.getByRole('button', { name: 'Unload to A1' })).toBeVisible();
});

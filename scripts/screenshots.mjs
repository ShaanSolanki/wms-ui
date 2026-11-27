// Regenerates docs/screenshots. Needs the UI + API running and saved sessions
// from a previous `npm test` run (playwright/.auth/*.json).
//   node scripts/screenshots.mjs
import { chromium, devices } from '@playwright/test';

const base = process.env.UI_BASE_URL || 'http://127.0.0.1:5173';
const browser = await chromium.launch();

async function shot(role, path, file, options = {}, act) {
  const { full, ...contextOptions } = options;
  const context = await browser.newContext({
    baseURL: base,
    storageState: `playwright/.auth/${role}.json`,
    colorScheme: 'light',
    ...contextOptions,
  });
  const page = await context.newPage();
  await page.goto(path);
  await page.waitForLoadState('networkidle');
  if (act) await act(page);
  await page.waitForTimeout(800);
  await page.screenshot({ path: `docs/screenshots/${file}`, fullPage: !!full });
  await context.close();
}

const openOccupied = async (page) => {
  await page.locator('[data-state="occupied"]').first().click();
  await page.getByTestId('pallet-details').waitFor();
};
const desktop = { viewport: { width: 1280, height: 800 } };

await shot('technician', '/map', 'map-desktop.png', desktop, openOccupied);
await shot('auditor', '/map', 'map-dark.png', { ...desktop, colorScheme: 'dark' });
await shot('auditor', '/dashboard', 'dashboard.png', { ...desktop, full: true });
await shot('technician', '/map', 'map-mobile.png', devices['Pixel 7']);
await shot('technician', '/map', 'map-mobile-sheet.png', devices['Pixel 7'], openOccupied);
await shot('technician', '/shuttle', 'shuttle.png', { viewport: { width: 1280, height: 700 } });
await browser.close();

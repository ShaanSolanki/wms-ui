import { asRole, cellButton, expect, fillLoadForm, test, uniquePallet } from './fixtures';

/**
 * The brief: "show changes made in another session within five seconds".
 * Two separate browser sessions (different users, different contexts): the technician loads
 * through the UI and the auditor's open map must show it within 5 s without a reload.
 */
test('a load in one session appears in another session within 5 seconds', async ({ browser, techApi }) => {
  const [code] = await techApi.freeLocations(1);
  const pallet = uniquePallet();

  const auditorContext = await browser.newContext(asRole('auditor'));
  const technicianContext = await browser.newContext(asRole('technician'));
  const auditorPage = await auditorContext.newPage();
  const technicianPage = await technicianContext.newPage();

  await auditorPage.goto('/map');
  await expect(cellButton(auditorPage, code!)).toHaveAttribute('data-state', 'free');

  await technicianPage.goto('/map');
  await cellButton(technicianPage, code!).click();
  const dialog = await fillLoadForm(technicianPage, pallet);
  await dialog.getByRole('button', { name: 'Load pallet' }).click();
  await expect(technicianPage.getByText(`${pallet.pallet_number} stored in ${code}`)).toBeVisible();
  await techApi.trackByNumber(pallet.pallet_number);
  const savedAt = Date.now();

  // No reload, no navigation: polling alone must bring the change in under 5 s.
  await expect(cellButton(auditorPage, code!)).toHaveAccessibleName(`${code}, occupied, pallet ${pallet.pallet_number}`, {
    timeout: 5_000,
  });
  expect(Date.now() - savedAt).toBeLessThan(5_000);

  // And the reverse direction for unload.
  await techApi.cleanup();
  await expect(cellButton(auditorPage, code!)).toHaveAttribute('data-state', 'free', { timeout: 5_000 });

  await auditorContext.close();
  await technicianContext.close();
});

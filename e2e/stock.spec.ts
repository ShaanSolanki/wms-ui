import { asRole, cellButton, expect, fillLoadForm, test, uniquePallet } from './fixtures';

test.use(asRole('technician'));

test.describe('Technician stock operations', () => {
  test('loads a pallet into a free location and sees it on the map', async ({ page, techApi }) => {
    const [code] = await techApi.freeLocations(1);
    const pallet = uniquePallet();
    await page.goto('/map');

    // Selecting a free cell opens Load with that destination prefilled.
    await expect(cellButton(page, code!)).toHaveAttribute('data-state', 'free');
    await cellButton(page, code!).click();
    const dialog = await fillLoadForm(page, pallet);
    await expect(dialog.getByRole('textbox', { name: 'Destination storage location' })).toHaveValue(code!);
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await techApi.trackByNumber(pallet.pallet_number);

    await expect(page.getByText(`${pallet.pallet_number} stored in ${code}`)).toBeVisible();
    const cell = cellButton(page, code!);
    await expect(cell).toHaveAttribute('data-state', 'occupied');
    await expect(cell).toContainText('Occupied');
    await expect(cell).toHaveAccessibleName(`${code}, occupied, pallet ${pallet.pallet_number}`);

    // The details panel opens on the new pallet with the values we entered.
    const details = page.getByTestId('pallet-details');
    await expect(details).toContainText(pallet.pallet_number);
    await expect(details).toContainText(pallet.barcode);
    await expect(details).toContainText(pallet.item_name);
    await expect(details).toContainText(String(pallet.quantity));

    // The API agrees: the pallet is stored at that location.
    const apiCell = await techApi.cell(code!);
    expect(apiCell.pallet?.pallet_number).toBe(pallet.pallet_number);
  });

  test('unloads a pallet: location becomes free and pallet leaves stock', async ({ page, techApi }) => {
    const [code] = await techApi.freeLocations(1);
    const loaded = await techApi.load(code!);
    await page.goto('/map');

    await cellButton(page, code!).click();
    const drawer = page.getByRole('region', { name: `Location ${code}` });
    await expect(drawer.getByTestId('pallet-details')).toContainText(loaded.pallet_number);
    await drawer.getByRole('button', { name: 'Unload to A1' }).click();

    // The confirmation names the pallet before anything happens.
    const confirm = page.getByRole('dialog', { name: 'Unload pallet?' });
    await expect(confirm).toContainText(loaded.pallet_number);
    await confirm.getByRole('button', { name: `Unload ${loaded.pallet_number}` }).click();

    await expect(page.getByText(`${loaded.pallet_number} left ${code} and was returned to A1`)).toBeVisible();
    await expect(cellButton(page, code!)).toHaveAttribute('data-state', 'free');
    await expect(cellButton(page, code!)).toContainText('Free');

    const inStock = await techApi.ctx.get(`/api/pallets/?status=in_stock&q=${loaded.pallet_number}`);
    expect(await inStock.json()).toEqual([]);
    const history = await (await techApi.ctx.get(`/api/pallets/${loaded.id}/`)).json();
    expect(history).toMatchObject({ status: 'unloaded', location: null });
  });

  test('a location filled by someone else while the dialog is open is rejected', async ({ page, techApi }) => {
    const [code] = await techApi.freeLocations(1);
    const mine = uniquePallet();
    await page.goto('/map');
    await cellButton(page, code!).click();
    const dialog = await fillLoadForm(page, mine);

    // Another user fills the same location before we press the button.
    const theirs = await techApi.load(code!);
    await dialog.getByRole('button', { name: 'Load pallet' }).click();

    await expect(page.getByText(`${code} is already occupied`).first()).toBeVisible();
    await expect(page.getByText('The warehouse changed')).toBeVisible();
    // Nothing of ours was stored, and the map shows the other user's pallet.
    const res = await techApi.ctx.get(`/api/pallets/?q=${mine.pallet_number}`);
    expect(await res.json()).toEqual([]);
    await dialog.getByRole('button', { name: 'Cancel' }).click();
    await expect(cellButton(page, code!)).toHaveAccessibleName(`${code}, occupied, pallet ${theirs.pallet_number}`);
  });

  test('form validation blocks bad input without calling the API', async ({ page }) => {
    let loadRequests = 0;
    page.on('request', (req) => {
      if (req.url().includes('/api/pallets/load/')) loadRequests += 1;
    });
    await page.goto('/map');
    await page.getByRole('button', { name: 'Load pallet' }).click();
    const dialog = page.getByRole('dialog', { name: 'Load pallet' });

    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByText('Pallet number is required')).toBeVisible();
    await expect(dialog.getByText('Quantity is required')).toBeVisible();
    await expect(dialog.getByText('Choose a destination')).toBeVisible();

    await fillLoadForm(page, { pallet_number: 'P', barcode: '12', item_name: 'Bolts', quantity: '0' });
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByText('Use 3-20 letters, digits or dashes, e.g. PLT-104')).toBeVisible();
    await expect(dialog.getByText('Use 6-32 letters, digits or dashes')).toBeVisible();
    await expect(dialog.getByText('At least 1')).toBeVisible();

    await dialog.getByLabel('Quantity').fill('12.5');
    await dialog.getByRole('button', { name: 'Load pallet' }).click();
    await expect(dialog.getByText('Enter a whole number')).toBeVisible();

    expect(loadRequests).toBe(0);
  });

  test('A1 is the transfer point: not a destination and cannot be unloaded', async ({ page, techApi }) => {
    await page.goto('/map');
    const a1 = cellButton(page, 'A1');
    await expect(a1).toHaveAttribute('data-state', 'transfer');
    await expect(a1).toHaveAccessibleName('A1, transfer point');

    await a1.click();
    const drawer = page.getByRole('region', { name: 'Location A1' });
    await expect(drawer.getByText('Transfer point')).toBeVisible();
    await expect(drawer.getByRole('button', { name: /unload/i })).toHaveCount(0);
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Load pallet' }).click();
    await page.getByRole('textbox', { name: 'Destination storage location' }).click();
    await expect(page.getByRole('option', { name: 'A1', exact: true })).toHaveCount(0);

    // The API refuses too, whatever the UI does.
    const load = await techApi.ctx.post('/api/pallets/load/', { data: { ...uniquePallet(), location: 'A1' } });
    expect(load.status()).toBe(400);
    const unload = await techApi.ctx.post('/api/locations/A1/unload/', { data: { expected_pallet_id: 1 } });
    expect(unload.status()).toBe(400);
  });
});

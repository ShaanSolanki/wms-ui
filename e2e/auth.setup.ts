import { expect, test as setup } from '@playwright/test';

import { credentials, storageStatePath, type Role } from './env';

// Sign in once per role through the real login form and save the session for the other tests.
for (const role of ['admin', 'auditor', 'technician'] as Role[]) {
  setup(`sign in as ${role}`, async ({ page }) => {
    const { username, password } = credentials(role);
    await page.goto('/login');
    await page.getByLabel('Username').fill(username);
    await page.getByLabel('Password').fill(password);
    await page.getByRole('button', { name: 'Sign in' }).click();

    await expect(page).toHaveURL(/\/map$/);
    await expect(page.getByTestId('role-badge')).toHaveText(role);
    await page.context().storageState({ path: storageStatePath(role) });
  });
}

import { asRole, expect, test } from './fixtures';

test.use(asRole('admin'));

// Disposable values generated per run; never real credentials.
const tempPassword = () => `Tmp-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

test('admin creates a user, resets the password, then removes access', async ({ page, browser }) => {
  const username = `e2e_${Date.now().toString(36)}`;
  const firstPassword = tempPassword();
  const secondPassword = tempPassword();

  await page.goto('/users');
  await page.getByRole('button', { name: 'New user' }).click();
  const create = page.getByRole('dialog', { name: 'New user' });
  await create.getByLabel('Username').fill(username);
  await create.getByRole('textbox', { name: 'Role' }).click();
  await page.getByRole('option', { name: /^Auditor/ }).click();
  await create.getByLabel('Temporary password').fill(firstPassword);
  await create.getByRole('button', { name: 'Create user' }).click();

  await expect(page.getByText(`User ${username} created as auditor`)).toBeVisible();
  const row = page.getByTestId(`user-row-${username}`);
  await expect(row).toContainText('auditor');
  await expect(row).toContainText('Active');

  // Reset the password.
  await row.getByRole('button', { name: `Actions for ${username}` }).click();
  await page.getByRole('menuitem', { name: 'Reset password' }).click();
  const reset = page.getByRole('dialog', { name: `Reset password for ${username}` });
  await reset.getByLabel('New password').fill(secondPassword);
  await reset.getByRole('button', { name: 'Reset password' }).click();
  await expect(page.getByText(`Password reset for ${username}`)).toBeVisible();

  // The new user can sign in with the new password only.
  // Empty storage state: otherwise the context inherits this file's admin session.
  const other = await browser.newContext({ storageState: { cookies: [], origins: [] } });
  const userPage = await other.newPage();
  const signIn = async (password: string) => {
    await userPage.goto('/login');
    await userPage.getByLabel('Username').fill(username);
    await userPage.getByLabel('Password').fill(password);
    await userPage.getByRole('button', { name: 'Sign in' }).click();
  };
  await signIn(firstPassword);
  await expect(userPage.getByRole('alert')).toContainText('Incorrect username or password');
  await signIn(secondPassword);
  await expect(userPage.getByTestId('role-badge')).toHaveText('auditor');

  // Remove access.
  await row.getByRole('button', { name: `Actions for ${username}` }).click();
  await page.getByRole('menuitem', { name: 'Remove access' }).click();
  await page.getByRole('dialog', { name: 'Remove access?' }).getByRole('button', { name: `Remove ${username}` }).click();
  await expect(row).toContainText('Removed');

  // Their open session ends on the next request, and they cannot sign in again.
  await userPage.reload();
  await expect(userPage).toHaveURL(/\/login/);
  await signIn(secondPassword);
  await expect(userPage.getByRole('alert')).toContainText('Incorrect username or password, or the account is disabled');
  await other.close();
});

test('admin cannot remove their own access', async ({ page }) => {
  await page.goto('/users');
  const me = page.getByRole('row').filter({ hasText: '(you)' });
  await me.getByRole('button', { name: /Actions for/ }).click();
  await expect(page.getByRole('menuitem', { name: 'Remove access' })).toBeDisabled();
  await expect(page.getByRole('menuitem', { name: 'Change role' })).toBeDisabled();
});

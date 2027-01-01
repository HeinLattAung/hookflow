import {
  call,
  createOrganization,
  createProject,
  register,
} from '../account.ts';
import { expect, signIn, test } from './fixtures.ts';

test('a member is added, promoted, leaves, and the log tells it', async ({
  page,
  browser,
}) => {
  const owner = await register('Aye Aye');
  const friend = await register('Ko Ko');
  const organizationId = await createOrganization(owner.token);
  const { projectId } = await createProject(
    owner.token,
    organizationId,
    'https://example.com/hooks',
  );
  const url = `/projects/${projectId}/members`;
  await page.goto(url);
  await signIn(page, owner);
  const people = page
    .getByRole('list', { name: 'Members' })
    .getByRole('listitem');
  await expect(people).toHaveCount(1);
  await expect(people).toContainText('You are the only owner');
  await expect(people.getByRole('button')).toHaveCount(0);

  // Someone without an account first, then with the keyboard alone.
  await page.getByRole('button', { name: 'Add member' }).click();
  const form = page.getByRole('region', { name: 'Add member' });
  await form.getByLabel('Email').fill('nobody@example.com');
  await form.getByRole('button', { name: 'Add member' }).click();
  await expect(form.getByText('Nobody has an account')).toBeVisible();
  await form.getByLabel('Email').fill(friend.email);
  await page.keyboard.press('Tab');
  await expect(form.getByLabel('Developer')).toBeFocused();
  await page.keyboard.press('ArrowUp');
  await expect(form.getByLabel('Viewer')).toBeChecked();
  await page.keyboard.press('Enter');
  await expect(form).toBeHidden();
  await expect(page.getByRole('button', { name: 'Add member' })).toBeFocused();
  const koKo = people.filter({ hasText: 'Ko Ko' });
  await expect(koKo).toContainText('Viewer');

  await koKo.getByRole('button', { name: 'More for Ko Ko' }).click();
  await page.getByRole('menuitem', { name: 'Change role' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByLabel('Admin').check();
  await dialog.getByRole('button', { name: 'Change role' }).click();
  await expect(koKo).toContainText('Admin');

  // An admin manages neither the owner nor the role of owner.
  const other = await (await browser.newContext()).newPage();
  await other.goto(url);
  await signIn(other, friend);
  const menus = other.getByRole('button', { name: /^More for/ });
  await expect(menus).toHaveCount(1);
  await other.getByRole('button', { name: 'Add member' }).click();
  await expect(other.getByRole('radio')).toHaveCount(3);
  await other.getByRole('button', { name: 'Cancel' }).click();
  await menus.click();
  await other.getByRole('menuitem', { name: 'Leave organization' }).click();
  await other
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Leave organization' })
    .click();
  await expect(other).toHaveURL('/projects');
  await expect(other.getByText('You left Test shop')).toBeVisible();
  await expect(other.getByText('Create your first project')).toBeVisible();
  await other.goto(url);
  await expect(other.getByText('This project does not exist')).toBeVisible();
  await other.context().close();

  await page.getByRole('link', { name: 'Audit log' }).click();
  const entries = page.getByRole('main').getByRole('listitem');
  await expect(entries.nth(0)).toContainText('Ko Ko left the organization');
  await expect(entries.nth(0)).toContainText(friend.email);
  await expect(entries.nth(1)).toContainText(
    'Aye Aye changed the role of Ko Ko from viewer to admin',
  );
  await expect(entries.nth(2)).toContainText('Aye Aye added Ko Ko as viewer');
  await page.getByRole('combobox', { name: 'About' }).click();
  await page.getByRole('option', { name: 'Endpoints' }).click();
  await expect(entries).toHaveCount(1);
  await expect(entries).toContainText('added the endpoint example.com/hooks');
  await expect(entries).toContainText('In Orders');

  // Removed by someone else, which also needs a yes.
  await call(
    'POST',
    `/v1/organizations/${organizationId}/members`,
    owner.token,
    {
      email: friend.email,
      role: 'developer',
    },
  );
  await page.goto(url);
  await koKo.getByRole('button', { name: 'More for Ko Ko' }).click();
  await page.getByRole('menuitem', { name: 'Remove member' }).click();
  await page
    .getByRole('alertdialog')
    .getByRole('button', { name: 'Remove member' })
    .click();
  await expect(people).toHaveCount(1);
});

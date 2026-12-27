import { type Browser, expect, type Page, test } from '@playwright/test';
import { openMailbox } from './mailbox';

const mailbox = openMailbox();
test.beforeAll(() => mailbox.start());
test.afterAll(() => mailbox.stop());

const newEmail = () => `owner-${crypto.randomUUID()}@example.com`;

async function signIn(page: Page, email: string) {
  await page.goto('/sign-in');
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect.poll(() => mailbox.codeFor(email)).not.toBeNull();
  await page.getByLabel('6-digit code').fill(mailbox.codeFor(email)!);
}

/** Signs in with a real emailed code, creates a shop and opens the queue. */
async function openShop(page: Page): Promise<string> {
  await signIn(page, newEmail());
  await page.getByLabel('Name visitors will see').fill('Test Clinic');
  await page.getByLabel(/Call visitors back/).fill('1');
  await page.getByRole('button', { name: 'Create shop' }).click();
  await page.getByRole('button', { name: "Open today's queue" }).click();
  await expect(page.getByText('0 people waiting')).toBeVisible();
  const screen = page.getByRole('link', { name: 'Waiting room screen' });
  return (await screen.getAttribute('href'))!.split('/').pop()!;
}

/** Every visitor gets a separate browser, like separate phones. */
async function visitor(browser: Browser, code: string, name: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 375, height: 740 } });
  const phone = await context.newPage();
  await phone.goto(`/q/${code}`);
  await phone.getByLabel('Your first name').fill(name);
  await phone.getByRole('button', { name: 'Get my token' }).click();
  await expect(phone).toHaveURL(/\/t\//);
  return phone;
}

test('phones, desk and screen move together', async ({ page, browser }) => {
  const code = await openShop(page);
  const sara = await visitor(browser, code, 'Sara');
  const ali = await visitor(browser, code, 'Ali');
  const screen = await (await browser.newContext()).newPage();
  await screen.goto(`/tv/${code}`);
  await expect(page.getByText('2 people waiting')).toBeVisible();
  await expect(sara.getByText('You are next')).toBeVisible();
  await expect(ali.getByText('1 person before you')).toBeVisible();

  await page.getByRole('button', { name: 'Call 1' }).click();
  await expect(page.getByRole('heading', { name: 'Sara' })).toBeVisible();
  await expect(sara.getByText("It's your turn")).toBeVisible();
  await expect(ali.getByText('You are next')).toBeVisible();
  await expect(screen.getByText('Please come in')).toBeVisible();

  await page.getByRole('button', { name: '1 did not come' }).click();
  await expect(sara.getByText('You missed your turn')).toBeVisible();
  await expect(ali.getByText("It's your turn")).toBeVisible();

  await page.getByRole('button', { name: 'Put next' }).click();
  await expect(sara.getByText('You are next')).toBeVisible();
});

test('scanning the code twice shows the same token', async ({ page, browser }) => {
  const code = await openShop(page);
  const phone = await visitor(browser, code, 'Hina');
  const address = phone.url();
  await phone.goto(`/q/${code}`);
  await expect(phone).toHaveURL(address);
});

test('a visitor can leave, and the desk sees it', async ({ page, browser }) => {
  const code = await openShop(page);
  const phone = await visitor(browser, code, 'Bilal');
  await phone.getByRole('button', { name: 'Leave the queue' }).click();
  await phone.getByRole('button', { name: 'Leave the queue' }).click();
  await expect(phone.getByText('You are not in the queue')).toBeVisible();
  await expect(page.getByText('0 people waiting')).toBeVisible();
});

test('sends an email when the turn is close', async ({ page, browser }) => {
  const code = await openShop(page);
  await visitor(browser, code, 'First');
  await visitor(browser, code, 'Second');
  const phone = await visitor(browser, code, 'Third');
  const email = newEmail();
  await phone.getByLabel('Or get an email').fill(email);
  await phone.getByRole('button', { name: 'Save' }).click();
  await expect(phone.getByText('You will also get an email.')).toBeVisible();
  expect(mailbox.textsFor(email)).toHaveLength(0);
  await page.getByRole('button', { name: 'Call 1' }).click();
  await expect.poll(() => mailbox.textsFor(email).length).toBe(1);
  expect(mailbox.textsFor(email)[0]).toContain('Your turn is close');
});

test('a break reaches the visitors', async ({ page, browser }) => {
  const code = await openShop(page);
  const phone = await visitor(browser, code, 'Nida');
  await page.getByRole('button', { name: 'Take a break' }).click();
  await page.getByLabel(/Message for visitors/).fill('Back at 2:30');
  await page.getByRole('button', { name: 'Start break' }).click();
  await expect(phone.getByText('Back at 2:30')).toBeVisible();
  await page.getByRole('button', { name: 'Continue the queue' }).click();
  await expect(phone.getByText('Back at 2:30')).toHaveCount(0);
});

test('a lost connection is shown and repaired', async ({ page, browser }) => {
  const code = await openShop(page);
  const phone = await visitor(browser, code, 'Usman');
  await phone.context().route('**/live', (route) => route.abort());
  await phone.reload();
  await expect(phone.getByText('No connection')).toBeVisible();
  await page.getByLabel('Add someone without a phone').fill('Walk-in');
  await page.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByText('Token 2. Write it down for them.')).toBeVisible();
  await phone.context().unroute('**/live');
  await expect(phone.getByText('You are next')).toBeVisible({ timeout: 15_000 });
  await expect(phone.getByText('No connection')).toHaveCount(0);
});

test('refuses a wrong code and protects the desk', async ({ page }) => {
  await page.goto('/desk');
  await expect(page).toHaveURL('/sign-in');
  const email = newEmail();
  await page.getByLabel('Email').fill(email);
  await page.getByRole('button', { name: 'Send code' }).click();
  await expect.poll(() => mailbox.codeFor(email)).not.toBeNull();
  const wrong = mailbox.codeFor(email) === '123456' ? '654321' : '123456';
  await page.getByLabel('6-digit code').fill(wrong);
  await expect(page.getByRole('alert')).toContainText('not right');
});

test('the home page demo moves the line', async ({ page }) => {
  await page.goto('/');
  const phone = page.getByRole('group', { name: "Sara's phone" });
  await expect(phone).toContainText('6 people before you');
  await page.getByRole('button', { name: 'Next patient' }).click();
  await expect(phone).toContainText('5 people before you');
});

test('nothing overflows on a small phone', async ({ page }) => {
  const code = await openShop(page);
  await page.setViewportSize({ width: 360, height: 700 });
  for (const path of ['/', '/desk', '/settings', '/poster', `/q/${code}`, `/tv/${code}`]) {
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    const extra = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(extra, path).toBe(0);
  }
});

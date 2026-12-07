import { expect, test } from '@playwright/test';

// The form posts to the CMS itself (POST <STRAPI_URL>/api/contact/submit),
// baked at build time. Intercept by path so the host does not matter.
const SUBMIT_PATH = '**/api/contact/submit';

async function fillValidForm(form: import('@playwright/test').Locator) {
  await form.getByLabel(/^Prénom/).fill('Marie');
  await form.getByLabel(/^Nom/).fill('Dupont');
  await form.getByLabel(/Email/).fill('marie@example.fr');
  await form.getByLabel(/Lieu du mariage/).fill('Provence');
  await form.getByLabel(/idées et envies/).fill('Une belle fête');
  // Pick a future date in the day picker.
  const day = form.locator('.datepicker-day:not([disabled])').first();
  await day.click();
}

test('contact page renders the CMS-driven form', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/contact');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Parlez-moi de votre projet');
  const form = page.locator('form[data-contact-form]');
  await expect(form).toBeVisible();
  await expect(form.getByLabel(/^Prénom/)).toBeVisible();
  await expect(form.getByLabel(/Email/)).toBeVisible();
  await expect(form.getByRole('button', { name: 'Envoyer' })).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('contact form requires at least one project choice', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillValidForm(form);
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText('Choisissez au moins une option.')).toBeVisible();
});

test('contact form submits and shows the CMS success message', async ({ page }) => {
  await page.route(SUBMIT_PATH, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillValidForm(form);
  await form.getByLabel(/^Live-painting/).check();
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText(/Merci ! Votre message a bien été envoyé/)).toBeVisible();
});

test('contact form shows the failure message when the server rejects the submission', async ({
  page,
}) => {
  await page.route(SUBMIT_PATH, async (route) => {
    await route.fulfill({
      status: 422,
      contentType: 'application/json',
      body: JSON.stringify({ error: { message: 'Veuillez vérifier votre adresse email.' } }),
    });
  });
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillValidForm(form);
  await form.getByLabel(/^Live-painting/).check();
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText(/L'envoi a échoué/)).toBeVisible();
});

test('contact form honeypot still shows success to the sender', async ({ page }) => {
  await page.route(SUBMIT_PATH, async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillValidForm(form);
  await form.getByLabel(/^Live-painting/).check();
  // Bots fill the hidden company field; simulate one and submit.
  await form.locator('input[name="company"]').evaluate((el) => {
    (el as HTMLInputElement).value = 'spam-bot-inc';
  });
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText(/Merci ! Votre message a bien été envoyé/)).toBeVisible();
});

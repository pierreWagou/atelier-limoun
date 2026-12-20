import type { Locator } from '@playwright/test';
import { expect, test } from '@playwright/test';

// The form posts to the CMS itself (POST <STRAPI_URL>/api/contact/submit),
// baked at build time. Intercept by path so the host does not matter.
const SUBMIT_PATH = '**/api/contact/submit';

// The lieu autocomplete talks to the BAN API; stub it empty by default so
// other tests never depend on the network. The autocomplete test below
// registers its own fixture route afterwards, which wins.
test.beforeEach(async ({ page }) => {
  await page.route('**/api-adresse.data.gouv.fr/search/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ features: [] }),
    });
  });
});

async function goNext(form: Locator) {
  await form.getByRole('button', { name: 'Continuer' }).click();
}

async function fillStep1(form: Locator, withPartner = false) {
  await form.getByLabel(/^Prénom \*$/).fill('Marie');
  await form.getByLabel(/^Nom \*$/).fill('Dupont');
  await form.getByLabel(/^Email \*$/).fill('marie@example.fr');
  if (withPartner) {
    await form.getByLabel(/Ajouter mon\/ma partenaire/).check();
  }
  await goNext(form);
}

// Assumes the partner step is active (toggle ticked on step 1). Scoped to
// the section: partner labels now duplicate the step-1 labels.
async function fillPartnerStep(form: Locator) {
  const step = form.locator('section[data-step-title="Votre partenaire"]');
  await step.getByLabel(/Prénom/).fill('Paul');
  await step.getByLabel(/Nom/).fill('Martin');
  await step.getByLabel(/Email/).fill('paul.martin@example.fr');
  await step.getByLabel(/Numéro de téléphone/).fill('0612345678');
  await goNext(form);
}

async function fillStep2(form: Locator) {
  // Pick a future date in the day picker.
  const day = form.locator('.datepicker-day:not([disabled])').first();
  await day.click();
  await form.getByLabel(/Lieu du mariage/).fill('Provence');
  await goNext(form);
}

// Fills steps 1–2 (partner step skipped while unticked) and lands on the
// project step, leaving the choice to the caller (labels are owner-edited
// CMS copy, so specs must not pin a specific wording).
async function fillValidForm(form: Locator) {
  await fillStep1(form);
  await fillStep2(form);
}

async function checkFirstProjectAndContinue(form: Locator) {
  await form.locator('fieldset[data-required-group] label').first().click();
  await goNext(form);
  await form.getByLabel(/idées et envies/).fill('Une belle fête');
}

test('contact page renders the CMS-driven wizard', async ({ page }) => {
  const pageErrors: Error[] = [];
  page.on('pageerror', (err) => pageErrors.push(err));

  await page.goto('/contact');

  await expect(page.getByRole('heading', { level: 1 })).toContainText('Parlez-moi de votre projet');
  const form = page.locator('form[data-contact-form]');
  await expect(form).toBeVisible();
  await expect(form.getByLabel(/^Prénom \*$/)).toBeVisible();
  await expect(form.getByLabel(/^Email \*$/)).toBeVisible();
  await expect(form.getByRole('button', { name: 'Continuer' })).toBeVisible();
  await expect(form.getByRole('button', { name: 'Envoyer' })).toBeHidden();
  await expect(form.getByLabel(/Lieu du mariage/)).toBeHidden();
  await expect(
    form.locator('section[data-step-title="Votre partenaire"]').getByLabel(/Prénom/),
  ).toBeHidden();
  await expect(form.getByText(/Étape 1 sur 4/)).toBeVisible();
  await expect(form.locator('[data-progress-partner]')).toBeHidden();
  await form.getByLabel(/Ajouter mon\/ma partenaire/).check();
  await expect(form.locator('[data-progress-partner]')).toBeVisible();
  await expect(form.getByText(/Étape 1 sur 5/)).toBeVisible();
  expect(pageErrors).toEqual([]);
});

test('contact form requires at least one project choice', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillValidForm(form);
  await goNext(form);

  await expect(form.getByText('Choisissez au moins une option.')).toBeVisible();
});

test('contact form shows a French inline error for a malformed email', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await form.getByLabel(/^Prénom \*$/).fill('Marie');
  await form.getByLabel(/^Nom \*$/).fill('Dupont');
  const email = form.getByLabel(/^Email \*$/);
  await email.fill('sf');
  await goNext(form);

  await expect(form.getByText('Veuillez saisir une adresse email valide.')).toBeVisible();
  await expect(email).toHaveClass(/input-error/);
  await expect(email).toHaveAttribute('aria-invalid', 'true');
  await expect(email).toBeFocused();
  await expect(form.locator('[data-field="email"] [data-field-icon]')).toBeVisible();

  // Fixing the value clears the inline error.
  await email.fill('marie@example.fr');
  await expect(form.getByText('Veuillez saisir une adresse email valide.')).toBeHidden();
  await expect(email).not.toHaveClass(/input-error/);
  await expect(form.locator('[data-field="email"] [data-field-icon]')).toBeHidden();
  await expect(email).not.toHaveAttribute('aria-invalid', 'true');
});

test('contact form shows a French inline error for a missing required field', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await goNext(form);

  await expect(form.getByText('Veuillez indiquer votre prénom.')).toBeVisible();
  await expect(form.getByLabel(/^Prénom \*$/)).toHaveAttribute('aria-invalid', 'true');
  await expect(form.getByLabel(/^Prénom \*$/)).toBeFocused();
});

test('contact form shows inline errors on the partner step', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillStep1(form, true);

  const step = form.locator('section[data-step-title="Votre partenaire"]');
  await goNext(form);

  await expect(step.getByText('Veuillez indiquer le prénom de votre partenaire.')).toBeVisible();
  await expect(step.getByLabel(/Prénom/)).toHaveAttribute('aria-invalid', 'true');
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
  await checkFirstProjectAndContinue(form);
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText(/Merci de votre confiance/)).toBeVisible();
  await expect(form.getByRole('link', { name: /Retour à l’accueil/ })).toBeVisible();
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
  await checkFirstProjectAndContinue(form);
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText(/L'envoi a échoué/)).toBeVisible();
});

test('contact form sends the partner fields when the partner is added', async ({ page }) => {
  let payload: Record<string, unknown> | null = null;
  await page.route(SUBMIT_PATH, async (route) => {
    payload = route.request().postDataJSON() as Record<string, unknown>;
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true }),
    });
  });
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillStep1(form, true);
  await fillPartnerStep(form);
  await fillStep2(form);
  await checkFirstProjectAndContinue(form);
  await form.getByRole('button', { name: 'Envoyer' }).click();

  await expect(form.getByText(/Merci de votre confiance/)).toBeVisible();
  expect(payload).toMatchObject({
    partenairePrenom: 'Paul',
    partenaireNom: 'Martin',
    partenaireEmail: 'paul.martin@example.fr',
    partenaireTelephone: '0612345678',
  });
});

test('contact form couples the project offers (papeterie complète, peinture xor)', async ({
  page,
}) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');
  await fillValidForm(form);

  const byValue = (value: string) => form.locator(`input[name="projet"][value="${value}"]`);
  const chip = (value: string) =>
    form.locator(`fieldset[data-required-group] label:has(input[value="${value}"])`);

  await chip('complete').click();
  await expect(byValue('illustration')).toBeChecked();
  await expect(byValue('faire-part')).toBeChecked();
  await expect(byValue('complete')).toBeChecked();
  await expect(byValue('autre-papeterie')).not.toBeChecked();

  await chip('live-painting').click();
  await expect(byValue('live-painting')).toBeChecked();
  await chip('atelier').click();
  await expect(byValue('atelier')).toBeChecked();
  await expect(byValue('live-painting')).not.toBeChecked();
});

test('contact form allows a partner without email or phone', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillStep1(form, true);
  const step = form.locator('section[data-step-title="Votre partenaire"]');
  await step.getByLabel(/Prénom/).fill('Paul');
  await step.getByLabel(/Nom/).fill('Martin');
  await goNext(form);

  await expect(form.getByLabel(/Lieu du mariage/)).toBeVisible();
});

test('contact form submits without the free-text message', async ({ page }) => {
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
  await form.locator('fieldset[data-required-group] label').first().click();
  await goNext(form);

  // No message typed: the free-text field is optional.
  await form.getByRole('button', { name: 'Envoyer' }).click();
  await expect(form.getByText(/Merci de votre confiance/)).toBeVisible();
});

test('contact form autocompletes the lieu from the BAN API', async ({ page }) => {
  await page.route('**/api-adresse.data.gouv.fr/search/**', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({
        features: [
          { properties: { label: 'Aix-en-Provence (13100)' } },
          { properties: { label: 'Cours Mirabeau, 13100 Aix-en-Provence' } },
        ],
      }),
    });
  });
  await page.goto('/contact');
  const form = page.locator('form[data-contact-form]');

  await fillStep1(form);
  const lieu = form.getByLabel(/Lieu du mariage/);
  await lieu.pressSequentially('Aix');

  const list = form.locator('[data-place-suggestions]');
  await expect(list.getByText('Aix-en-Provence (13100)')).toBeVisible();
  await expect(list.getByText('Cours Mirabeau, 13100 Aix-en-Provence')).toBeVisible();

  await lieu.press('ArrowDown');
  await lieu.press('Enter');
  await expect(lieu).toHaveValue('Aix-en-Provence (13100)');
  await expect(list).toBeHidden();

  // Free text still works without picking a suggestion.
  await lieu.fill('Un domaine près de Gordes');
  await form.locator('.datepicker-day:not([disabled])').first().click();
  await goNext(form);
  await expect(form.getByRole('heading', { name: 'Votre projet' })).toBeVisible();
});

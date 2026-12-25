import { expect, test } from '@playwright/test'

test('patient can register and open account settings', async ({ page }) => {
  const email = `e2e-${crypto.randomUUID()}@example.com`

  await page.goto('/')
  await page.getByRole('button', { name: 'Créer un compte patient' }).click()
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel('Mot de passe').first().fill('E2e-test-pass-934!')
  await page.getByLabel('Confirmer le mot de passe').fill('E2e-test-pass-934!')
  await page.getByRole('button', { name: 'Créer mon compte patient' }).click()

  await expect(page.getByRole('heading', { name: 'Prenez soin de votre temps' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Pages de l’espace' })
    .getByRole('link', { name: 'Paramètres du compte' })
    .click()

  await expect(page.getByRole('heading', { name: 'Vos paramètres' })).toBeVisible()
  await expect(page.getByLabel('Adresse e-mail')).toHaveValue(email)
})

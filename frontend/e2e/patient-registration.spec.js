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

  await page.getByTestId('language-select').selectOption('en')
  await expect(page.getByRole('heading', { name: 'Your settings' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your contact details' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  await page.getByTestId('theme-select').selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page
    .getByRole('navigation', { name: 'Workspace pages' })
    .getByRole('link', { name: 'Book a visit' })
    .click()
  await expect(page.getByRole('heading', { name: 'Choose a clinic' })).toBeVisible()
})

test('language and theme preferences are applied and persist after reload', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('language-select').selectOption('en')
  await expect(page.getByText('Welcome back', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await page.getByTestId('theme-select').selectOption('dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(20, 42, 48)')

  await page.reload()
  await expect(page.getByTestId('language-select')).toHaveValue('en')
  await expect(page.getByTestId('theme-select')).toHaveValue('dark')
  await expect(page.getByText('Welcome back', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(20, 42, 48)')
})

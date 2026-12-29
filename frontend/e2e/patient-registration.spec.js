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

  await page.getByTestId('language-en').click()
  await expect(page.getByRole('heading', { name: 'Your settings' })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Your contact details' })).toBeVisible()
  await expect(page.getByLabel('Email address')).toHaveValue(email)
  await page.getByTestId('theme-dark').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await page
    .getByRole('navigation', { name: 'Workspace pages' })
    .getByRole('link', { name: 'Book a visit' })
    .click()
  await expect(page.getByRole('heading', { name: 'Choose a clinic' })).toBeVisible()
  await page
    .getByRole('navigation', { name: 'Workspace pages' })
    .getByRole('link', { name: 'Tickets' })
    .click()
  await expect(page.getByRole('heading', { name: 'Your tickets at a glance' })).toBeVisible()
  await expect(page.getByRole('combobox', { name: 'Ticket status' })).toBeVisible()
  await expect(page.getByLabel('From date')).toBeVisible()
  await expect(page.getByLabel('To date')).toBeVisible()
  await expect(page.getByLabel('Doctor')).toBeVisible()
  await expect(page.getByText('No tickets yet')).toBeVisible()
})

test('language and theme preferences are applied and persist after reload', async ({ page }) => {
  await page.goto('/')

  await page.getByTestId('language-en').click()
  await expect(page.getByText('Welcome back', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await page.getByTestId('language-fr').click()
  await expect(page.getByRole('heading', { name: 'Connectez-vous' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'fr')

  await page.getByTestId('theme-dark').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(20, 42, 48)')
  await page.getByTestId('theme-light').click()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light')

  await page.getByTestId('language-en').click()
  await page.getByTestId('theme-dark').click()
  await page.reload()
  await expect(page.getByTestId('language-en')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByTestId('theme-dark')).toHaveAttribute('aria-pressed', 'true')
  await expect(page.getByText('Welcome back', { exact: true })).toBeVisible()
  await expect(page.getByRole('heading', { name: 'Sign in' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.locator('html')).toHaveCSS('background-color', 'rgb(20, 42, 48)')
})

test('workspace sidebar collapses on desktop and opens from the mobile menu', async ({ page }) => {
  const email = `nav-e2e-${crypto.randomUUID()}@example.com`

  await page.setViewportSize({ width: 390, height: 844 })
  await page.goto('/')
  await page.getByRole('button', { name: 'Créer un compte patient' }).click()
  await page.getByLabel('Adresse e-mail').fill(email)
  await page.getByLabel('Mot de passe').first().fill('E2e-test-pass-934!')
  await page.getByLabel('Confirmer le mot de passe').fill('E2e-test-pass-934!')
  await page.getByRole('button', { name: 'Créer mon compte patient' }).click()

  const menuButton = page.locator('.mobile-menu-toggle')
  await expect(menuButton).toBeVisible()
  await expect(menuButton).toHaveAttribute('aria-label', 'Ouvrir le menu')
  await menuButton.click()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
  await expect(menuButton).toHaveAttribute('aria-label', 'Fermer le menu')

  const drawer = page.getByRole('dialog', { name: 'MENU PRINCIPAL' })
  await expect(drawer.getByRole('link', { name: 'Mes tickets' })).toBeVisible()
  await drawer.getByRole('link', { name: 'Mes tickets' }).click()
  await expect(page.getByRole('heading', { name: 'Vos tickets, en un coup d’œil' })).toBeVisible()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  await expect(menuButton).toHaveAttribute('aria-label', 'Ouvrir le menu')
  await menuButton.click()
  await expect(menuButton).toHaveAttribute('aria-expanded', 'true')
  await page.keyboard.press('Escape')
  await expect(menuButton).toHaveAttribute('aria-expanded', 'false')
  await expect(menuButton).toBeFocused()

  await page.setViewportSize({ width: 1280, height: 800 })
  await page.mouse.move(700, 300)
  const sidebar = page.locator('.workspace-sidebar')
  const main = page.locator('.workspace-main')
  const sidebarWidth = () => sidebar.evaluate((element) => element.getBoundingClientRect().width)
  const mainLeft = () => main.evaluate((element) => element.getBoundingClientRect().left)
  const navigationAlignment = async () => {
    const [sidebarBox, linkBox] = await Promise.all([
      sidebar.evaluate((element) => element.getBoundingClientRect().toJSON()),
      sidebar
        .locator('.nav-link')
        .first()
        .evaluate((element) => element.getBoundingClientRect().toJSON()),
    ])
    return Math.abs(sidebarBox.left + sidebarBox.width / 2 - (linkBox.left + linkBox.width / 2))
  }

  await expect.poll(sidebarWidth).toBeGreaterThan(70)
  await expect.poll(sidebarWidth).toBeLessThan(100)
  await expect.poll(mainLeft).toBeGreaterThan(70)
  await expect.poll(navigationAlignment).toBeLessThan(1)
  await page.mouse.move(30, 120)
  await expect.poll(sidebarWidth).toBeGreaterThan(250)
  await expect.poll(mainLeft).toBeGreaterThan(250)
  await page.mouse.move(700, 300)
  await expect.poll(sidebarWidth).toBeLessThan(100)
  await sidebar.getByRole('link', { name: 'Paramètres du compte' }).focus()
  await expect.poll(sidebarWidth).toBeGreaterThan(250)
  await expect.poll(mainLeft).toBeGreaterThan(250)
})

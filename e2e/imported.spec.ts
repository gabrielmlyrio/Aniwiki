import { expect, test } from '@playwright/test';

test('biblioteca importada tem imagens, expansão e links da origem', async ({ page }) => {
  await page.goto('/legacy');
  await expect(page.getByTestId('result-count')).toHaveText('77 animes');
  await expect(page.getByTestId('example-banner')).toHaveCount(0);
  await page.getByTestId('search').fill('Fullmetal');
  const card = page.getByTestId('card');
  await expect(card).toHaveCount(1);
  await expect(card).toContainText('Fullmetal Alchemist: Brotherhood');
  await expect(card.locator('.entry-rank')).toContainText('11');
  await expect.poll(() => card.locator('img').evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0)).toBe(true);
  await expect(card.locator('.entry-content')).toBeHidden();
  await card.locator('summary').click();
  await expect(card.locator('.entry-content')).toBeVisible();
  await expect(card).toContainText('Hiromu Arakawa');
  await expect(card).toContainText('Bones');
  await expect(card.locator('.entry-links a')).toHaveCount(4);
  await expect(card.locator('.entry-links a').first()).toHaveAttribute('rel', 'noopener noreferrer');
  await card.getByRole('button', { name: 'Abrir ficha completa' }).click();
  await expect(page.locator('.detail-cover')).toHaveAttribute('src', /assets\/imported\//);
});

test('todos os 77 registros carregam sem duplicatas e lista funciona no celular', async ({ page }) => {
  await page.goto('/legacy');
  await expect(page.getByTestId('result-count')).toHaveText('77 animes');
  await expect.poll(async () => {
    await page.getByTestId('catalog-scroll').evaluate(el => { el.scrollTop = el.scrollHeight; });
    return page.getByTestId('card').count();
  }).toBe(77);
  const ids = await page.getByTestId('card').evaluateAll(nodes => nodes.map(n => n.getAttribute('data-anime-id')));
  expect(new Set(ids).size).toBe(77);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/legacy?q=Fullmetal');
  await expect(page.getByTestId('card')).toHaveCount(1);
  await page.getByTestId('card').locator('summary').click();
  await expect(page.getByTestId('card').locator('.entry-content')).toBeVisible();
  expect(await page.getByTestId('catalog-scroll').evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

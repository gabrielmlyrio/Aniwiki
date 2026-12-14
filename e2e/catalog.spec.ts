import { expect, test } from '@playwright/test';
import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';

let fixture: unknown[];
test.beforeAll(async () => {
  const root = path.resolve('examples/catalog-original');
  const files = (await readdir(root, { recursive: true })).filter(file => file.endsWith('.json'));
  fixture = await Promise.all(files.map(async file => JSON.parse(await readFile(path.join(root, file), 'utf8'))));
});

test.beforeEach(async ({ page }) => {
  await page.route('**/data/catalog.json', route => route.fulfill({ json: { generated: true, animes: fixture } }));
  await page.goto('/legacy');
  await expect(page.getByTestId('example-banner')).toBeVisible();
});

test('sidebar e catálogo rolam separados', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 640 });
  const side = page.getByTestId('sidebar');
  const main = page.getByTestId('catalog-scroll');
  await main.evaluate(element => { element.scrollTop = 320; });
  expect(await side.evaluate(element => element.scrollTop)).toBe(0);
  await side.evaluate(element => { element.scrollTop = 80; });
  expect(await main.evaluate(element => element.scrollTop)).toBe(320);
});

test('salta para Z e ignora letra vazia', async ({ page }) => {
  await expect(page.getByTestId('letter-Q')).toBeDisabled();
  await page.getByTestId('letter-Z').click();
  await expect(page.locator('#letra-Z')).toBeInViewport();
  await expect(page.getByText('Zênite Azul (exemplo)')).toBeVisible();
  await expect(page.getByTestId('letter-Z')).toHaveAttribute('aria-current', 'true');
});

test('rolagem troca a letra ativa', async ({ page }) => {
  await page.getByTestId('catalog-scroll').evaluate(element => {
    const heading = document.getElementById('letra-B');
    const bar = element.querySelector('.filters');
    if (!heading) {
      return;
    }
    const delta = heading.getBoundingClientRect().top - element.getBoundingClientRect().top - (bar?.getBoundingClientRect().height ?? 0);
    element.scrollTop += delta;
  });
  await expect(page.getByTestId('letter-B')).toHaveAttribute('aria-current', 'true');
});

test('combina filtros, rejeita intervalo invertido e limpa', async ({ page }) => {
  await page.getByTestId('toggle-filters').click();
  await page.locator('summary').filter({ hasText: /^Ano$/ }).click();
  await page.locator('summary').filter({ hasText: /^Epis\u00f3dios$/ }).click();
  await page.getByTestId('year-min').fill('2018');
  await page.getByTestId('year-max').fill('2024');
  await page.getByTestId('episode-min').fill('12');
  await page.getByTestId('episode-max').fill('24');
  await expect(page.getByText('Aurora de Kirin (exemplo)')).toBeVisible();
  await expect(page.getByText('Maré Submersa (exemplo)')).toHaveCount(0);
  await page.getByTestId('clear-filters').click();
  await expect(page.getByTestId('result-count')).toHaveText('26 animes');
  await page.getByTestId('year-min').fill('2022');
  await page.getByTestId('year-max').fill('2000');
  await expect(page.getByTestId('validation')).toBeVisible();
  await expect(page.getByTestId('result-count')).toHaveText('26 animes');
});

test('ordenar por nota desliga as letras', async ({ page }) => {
  await page.getByTestId('sort').selectOption('rating');
  await expect(page.getByTestId('alpha-off')).toBeVisible();
  await expect(page.getByTestId('letter-A')).toBeDisabled();
  await expect(page.getByTestId('card').first()).toContainText('Maré Submersa (exemplo)');
});

test('voltar da ficha devolve a busca', async ({ page }) => {
  await page.getByTestId('search').fill('Aurora');
  await page.getByRole('button', { name: 'Aurora de Kirin (exemplo)', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Aurora de Kirin (exemplo)' })).toBeVisible();
  await page.getByTestId('back').click();
  await expect(page.getByTestId('search')).toHaveValue('Aurora');
});

test('carrega mais cards sem duplicar', async ({ page }) => {
  const scroller = page.getByTestId('catalog-scroll');
  await expect.poll(async () => {
    await scroller.evaluate(element => { element.scrollTop = element.scrollHeight; });
    return page.getByTestId('card').count();
  }).toBe(26);
  const ids = await page.getByTestId('card').evaluateAll(nodes => nodes.map(node => node.getAttribute('data-anime-id')));
  expect(new Set(ids).size).toBe(ids.length);
});

test('link do próximo episódio abre fora e não muda o progresso', async ({ page }) => {
  await page.goto('/anime/aurora-de-kirin');
  const link = page.getByTestId('continue');
  await expect(link).toHaveAttribute('href', 'https://example.com/aniwiki/aurora/t1e3');
  await expect(link).toHaveAttribute('target', '_blank');
  await expect(link).toHaveAttribute('rel', /noopener/);
  await expect(link).toHaveAttribute('rel', /noreferrer/);
  const progress = page.getByTestId('official-progress');
  const before = await progress.textContent();
  const popupPromise = page.waitForEvent('popup');
  await link.click();
  await (await popupPromise).close();
  await expect(progress).toHaveText(before ?? '');
});

test('sem link mostra indisponível', async ({ page }) => {
  await page.goto('/anime/ilha-dos-relogios');
  await expect(page.getByTestId('unavailable')).toBeVisible();
});

test('título acentuado cai na letra A e a busca ignora acento', async ({ page }) => {
  await expect(page.locator('#letra-A')).toContainText('Árvore de Sal (exemplo)');
  await page.getByTestId('search').fill('arvore');
  await expect(page.getByTestId('result-count')).toHaveText('1 anime');
  await expect(page.getByText('Árvore de Sal (exemplo)')).toBeVisible();
});

test('filme não aparece como episódio regular', async ({ page }) => {
  await page.getByTestId('search').fill('Jardim Invertido');
  const card = page.getByTestId('card');
  await expect(card).toContainText('Filme');
  await expect(card).not.toContainText('1 episódio');
});

test('nota desconhecida não aparece como zero', async ({ page }) => {
  await page.getByTestId('search').fill('Cinzas do Farol');
  await expect(page.getByTestId('card')).toContainText('Sem avaliação');
  await expect(page.getByTestId('card')).not.toContainText('0,0');
});

test('teclado, mobile e tela larga', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Ir para o catálogo' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#catalogo')).toBeFocused();
  await page.setViewportSize({ width: 390, height: 844 });
  const sidebar = page.getByTestId('sidebar');
  const closed = await sidebar.evaluate(element => element.getBoundingClientRect().x);
  expect(closed).toBeLessThan(0);
  await page.getByTestId('menu').click();
  await expect.poll(() => sidebar.evaluate(element => element.getBoundingClientRect().x)).toBeGreaterThanOrEqual(0);
  for (const viewport of [{ width: 2560, height: 1440 }, { width: 3840, height: 2160 }]) {
    await page.setViewportSize(viewport);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth + 1);
    expect(overflow).toBe(false);
  }
});


test('filtros ficam recolhidos e etiquetas podem ser removidas', async ({ page }) => {
  await expect(page.locator('#filter-panel')).toBeHidden();
  await page.getByTestId('toggle-filters').click();
  await page.locator('summary').filter({ hasText: /^G\u00eaneros$/ }).click();
  await page.getByLabel('Aventura', { exact: true }).check();
  await expect(page.getByRole('button', { name: 'Remover filtro G\u00eanero: Aventura', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Concluir', exact: true }).click();
  await expect(page.locator('#filter-panel')).toBeHidden();
  await page.getByRole('button', { name: 'Remover filtro G\u00eanero: Aventura', exact: true }).click();
  await expect(page.getByTestId('result-count')).toHaveText('26 animes');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByTestId('toggle-filters').click();
  await expect(page.locator('#filter-panel')).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)).toBe(false);
});

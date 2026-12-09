import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import type { Anime } from '../src/app/domain/models';
import { effectiveFilters, filterAnimes, invalidRanges, orderCatalog } from '../src/app/domain/filters';
import { resolveWatchLink } from '../src/app/domain/links';
import { enrich, mergeDraft } from '../src/app/domain/progress';
import { fold, formatScore, letterOf } from '../src/app/domain/text';
import { parseLibrary } from '../src/app/domain/validate';

function anime(partial: Partial<Anime> & Pick<Anime, 'id' | 'title'>): Anime {
  return {
    originalTitle: null,
    alternativeTitles: [],
    year: 2020,
    cover: null,
    banner: null,
    genres: [],
    tags: [],
    synopsis: null,
    studio: null,
    classification: null,
    releaseStatus: 'finished',
    communityRating: { score: null, source: null, updatedAt: null },
    personal: {
      status: 'planned',
      rating: null,
      favorite: false,
      currentSeason: 1,
      preferredPlatform: null,
      notes: '',
      dropReason: null,
      rewatchCount: 0,
      startedAt: null,
      completedAt: null,
      updatedAt: null,
    },
    links: [],
    seasons: [{
      id: 'regular-1',
      number: 1,
      type: 'regular',
      title: null,
      totalEpisodes: 12,
      watchedEpisodeNumbers: [],
      links: [],
      episodes: [],
    }],
    ...partial,
    personal: {
      status: 'planned',
      rating: null,
      favorite: false,
      currentSeason: 1,
      preferredPlatform: null,
      notes: '',
      dropReason: null,
      rewatchCount: 0,
      startedAt: null,
      completedAt: null,
      updatedAt: null,
      ...partial.personal,
    },
    communityRating: {
      score: null,
      source: null,
      updatedAt: null,
      ...partial.communityRating,
    },
  };
}

test('agrupa acento, número e símbolo', () => {
  assert.equal(letterOf('Árvore de Sal (exemplo)'), 'A');
  assert.equal(letterOf('Éter Partido (exemplo)'), 'E');
  assert.equal(letterOf('7 Portões (exemplo)'), '#');
  assert.equal(letterOf('#Fragmento (exemplo)'), '#');
  assert.equal(fold('Árvore'), fold('arvore'));
});

test('nota ausente não vira zero', () => {
  assert.equal(formatScore(null), 'Sem avaliação');
  assert.equal(formatScore(null).includes('0'), false);
  assert.equal(formatScore(8.4), '8,4');
});

test('filme e OVA não entram na contagem regular', () => {
  const item = enrich(anime({
    id: 'mix',
    title: 'Mistura',
    seasons: [
      { id: 'r', number: 1, type: 'regular', title: null, totalEpisodes: 12, watchedEpisodeNumbers: [1], links: [], episodes: [] },
      { id: 'f', number: 2, type: 'film', title: null, totalEpisodes: 1, watchedEpisodeNumbers: [], links: [], episodes: [] },
      { id: 'o', number: 3, type: 'ova', title: null, totalEpisodes: 3, watchedEpisodeNumbers: [], links: [], episodes: [] },
    ],
  }));
  assert.equal(item.regularSeasonCount, 1);
  assert.equal(item.regularEpisodeCount, 12);
  assert.deepEqual(item.extraFormats, ['Filme', 'OVA']);
});

test('quantidade desconhecida fica de fora do filtro numérico', () => {
  const known = enrich(anime({ id: 'known', title: 'Conhecido', communityRating: { score: 8, source: null, updatedAt: null } }));
  const unknown = enrich(anime({
    id: 'unknown',
    title: 'Desconhecido',
    seasons: [{ id: 'r', number: 1, type: 'regular', title: null, totalEpisodes: null, watchedEpisodeNumbers: [], links: [], episodes: [] }],
  }));
  const filtered = filterAnimes([known, unknown], { ...blank(), episodeMin: 1, episodeMax: 12, ratingMin: 7 });
  assert.deepEqual(filtered.map(item => item.id), ['known']);
  const open = filterAnimes([known, unknown], blank());
  assert.equal(open.length, 2);
});

test('filtros de categorias diferentes se cruzam e a mesma categoria soma', () => {
  const items = [
    enrich(anime({ id: 'a', title: 'Alpha', year: 2022, genres: ['Fantasia'], communityRating: { score: 8, source: null, updatedAt: null }, seasons: [season(12), season(12, 2)] })),
    enrich(anime({ id: 'b', title: 'Beta', year: 2004, genres: ['Drama'], communityRating: { score: 9, source: null, updatedAt: null } })),
    enrich(anime({ id: 'c', title: 'Cedro', year: 2021, genres: ['Ação', 'Fantasia'], communityRating: { score: 6, source: null, updatedAt: null } })),
  ];
  const filters = { ...blank(), yearMin: 2018, yearMax: 2024, episodeMin: 12, episodeMax: 24, seasonMin: 1, seasonMax: 2, ratingMin: 7, genres: ['Fantasia', 'Ação'] };
  assert.deepEqual(filterAnimes(items, filters).map(item => item.id), ['a']);
});

test('intervalo invertido é rejeitado e não filtra', () => {
  const items = [enrich(anime({ id: 'a', title: 'Alpha', year: 2004 }))];
  const filters = { ...blank(), yearMin: 2022, yearMax: 2000 };
  assert.deepEqual(invalidRanges(filters), ['Ano']);
  assert.equal(effectiveFilters(filters).yearMin, null);
  assert.equal(filterAnimes(items, filters).length, 1);
});

test('ordenação por nota desliga o agrupamento e manda nota vazia para o fim', () => {
  const items = [
    enrich(anime({ id: 'low', title: 'Baixa', communityRating: { score: 6, source: null, updatedAt: null } })),
    enrich(anime({ id: 'none', title: 'Sem nota' })),
    enrich(anime({ id: 'high', title: 'Alta', communityRating: { score: 9.5, source: null, updatedAt: null } })),
  ];
  const ordered = orderCatalog(items, 'rating');
  assert.deepEqual(ordered.map(item => item.id), ['high', 'low', 'none']);
});

test('resolve episódio, temporada, link geral ou indisponível sem alterar progresso', () => {
  const episodeLink = enrich(anime({
    id: 'ep',
    title: 'Episódio',
    personal: { status: 'watching', preferredPlatform: 'Lumen' },
    links: [{ platform: 'Nuvem', url: 'https://example.com/geral', language: null, dubbed: false, subtitled: true, quality: null, accessType: null, preferred: false }],
    seasons: [{
      id: 'regular-1', number: 1, type: 'regular', title: null, totalEpisodes: 12, watchedEpisodeNumbers: [1, 2], links: [
        { platform: 'Orbe', url: 'https://example.com/temporada', language: null, dubbed: false, subtitled: true, quality: null, accessType: null, preferred: false },
      ],
      episodes: [{ id: 'e3', number: 3, title: null, links: [{ platform: 'Lumen', url: 'https://example.com/ep', language: null, dubbed: false, subtitled: true, quality: null, accessType: null, preferred: true }] }],
    }],
  }));
  const before = [...episodeLink.seasons[0].watchedEpisodeNumbers];
  const resolved = resolveWatchLink(episodeLink, 1, 3);
  assert.equal(resolved.level, 'episode');
  assert.equal(resolved.url, 'https://example.com/ep');
  assert.deepEqual(episodeLink.seasons[0].watchedEpisodeNumbers, before);

  const seasonOnly = enrich(anime({
    id: 'season',
    title: 'Temporada',
    seasons: [{
      id: 'regular-1', number: 1, type: 'regular', title: null, totalEpisodes: 12, watchedEpisodeNumbers: [],
      links: [{ platform: 'Lumen', url: 'https://example.com/temporada', language: null, dubbed: null, subtitled: null, quality: null, accessType: null, preferred: true }],
      episodes: [],
    }],
  }));
  assert.equal(resolveWatchLink(seasonOnly, 1, 4).level, 'season');

  const general = enrich(anime({
    id: 'general',
    title: 'Geral',
    links: [{ platform: 'Nuvem', url: 'https://example.com/geral', language: null, dubbed: null, subtitled: null, quality: null, accessType: null, preferred: true }],
  }));
  assert.equal(resolveWatchLink(general, 1, 1).level, 'anime');
  assert.equal(resolveWatchLink(enrich(anime({ id: 'none', title: 'Nenhum' })), 1, 1).available, false);
});

test('rascunho não altera o objeto oficial', () => {
  const original = anime({ id: 'draft', title: 'Rascunho' });
  const merged = mergeDraft(original, { updatedAt: '2026-06-01T00:00:00.000Z', seasons: [{ number: 1, watchedEpisodeNumbers: [1] }] });
  assert.deepEqual(original.seasons[0].watchedEpisodeNumbers, []);
  assert.deepEqual(merged.seasons[0].watchedEpisodeNumbers, [1]);
});

test('id duplicado e progresso inválido bloqueiam a biblioteca', () => {
  const valid = anime({ id: 'valido', title: 'Válido' });
  const duplicated = parseLibrary([
    { path: 'a.json', value: valid },
    { path: 'b.json', value: { ...valid } },
  ]);
  assert.equal(duplicated.errors.some(error => error.includes('duplicado')), true);

  const broken = parseLibrary([{
    path: 'c.json',
    value: {
      ...valid,
      id: 'quebrado',
      seasons: [{ ...valid.seasons[0], watchedEpisodeNumbers: [1, 1, 30] }],
    },
  }]);
  assert.equal(broken.animes.length, 0);
  assert.equal(broken.errors.length > 0, true);
});

test('build recusa JSON inválido e reflete alteração válida', async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'aniwiki-'));
  const data = path.join(root, 'animes');
  const out = path.join(root, 'catalog.json');
  await mkdir(data);
  const file = path.join(data, 'valido.json');
  await writeFile(file, JSON.stringify(anime({ id: 'valido', title: 'Primeiro' })));
  const first = runBuild(data, out);
  assert.equal(first.status, 0, first.stderr);
  const created = JSON.parse(await readFile(out, 'utf8')) as { animes: { title: string }[] };
  assert.equal(created.animes[0].title, 'Primeiro');

  await writeFile(file, JSON.stringify(anime({ id: 'valido', title: 'Segundo' })));
  const second = runBuild(data, out);
  assert.equal(second.status, 0, second.stderr);
  const updated = JSON.parse(await readFile(out, 'utf8')) as { animes: { title: string }[] };
  assert.equal(updated.animes[0].title, 'Segundo');

  await writeFile(path.join(data, 'copia.json'), JSON.stringify(anime({ id: 'valido', title: 'Copia' })));
  const blocked = runBuild(data, out);
  assert.notEqual(blocked.status, 0);
  assert.match(blocked.stderr, /duplicado/);
  await rm(root, { recursive: true, force: true });
});

function season(total: number, number = 1): Anime['seasons'][number] {
  return { id: `regular-${number}`, number, type: 'regular', title: null, totalEpisodes: total, watchedEpisodeNumbers: [], links: [], episodes: [] };
}

function blank() {
  return {
    query: '',
    yearMin: null,
    yearMax: null,
    episodeMin: null,
    episodeMax: null,
    seasonMin: null,
    seasonMax: null,
    ratingMin: null,
    ratingMax: null,
    personalRatingMin: null,
    personalRatingMax: null,
    genres: [],
    tags: [],
    personalStatuses: [],
    releaseStatuses: [],
    platforms: [],
    languages: [],
    studios: [],
    favorite: false,
    sort: 'az' as const,
  };
}

function runBuild(data: string, out: string) {
  return spawnSync(process.execPath, ['--import', 'tsx', 'scripts/build-catalog.ts', '--data', data, '--out', out], {
    cwd: process.cwd(),
    encoding: 'utf8',
  });
}

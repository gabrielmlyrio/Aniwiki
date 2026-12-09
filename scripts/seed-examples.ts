import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Anime, Episode, Personal, Season, SeasonType, WatchLink } from '../src/app/domain/models';
import { letterOf } from '../src/app/domain/text';

function all(count: number): number[] {
  return Array.from({ length: count }, (_, index) => index + 1);
}

function link(platform: string, slug: string, extra: Partial<WatchLink> = {}): WatchLink {
  return {
    platform,
    url: `https://example.com/aniwiki/${slug}`,
    language: 'ja',
    dubbed: false,
    subtitled: true,
    quality: '1080p',
    accessType: 'assinatura',
    preferred: false,
    ...extra,
  };
}

function episode(number: number, links: WatchLink[]): Episode {
  return { id: `e${number}`, number, title: null, links };
}

function season(
  number: number,
  total: number | null,
  watched: number[] = [],
  type: SeasonType = 'regular',
  extra: Partial<Season> = {},
): Season {
  return {
    id: `${type}-${number}`,
    number,
    type,
    title: null,
    totalEpisodes: total,
    watchedEpisodeNumbers: watched,
    links: [],
    episodes: [],
    ...extra,
  };
}

function make(draft: {
  id: string;
  title: string;
  year: number | null;
  seasons: Season[];
  genres?: string[];
  tags?: string[];
  studio?: string | null;
  classification?: string | null;
  releaseStatus?: Anime['releaseStatus'];
  score?: number | null;
  originalTitle?: string | null;
  alternativeTitles?: string[];
  personal?: Partial<Personal>;
  links?: WatchLink[];
}): Anime {
  return {
    id: draft.id,
    title: draft.title,
    originalTitle: draft.originalTitle ?? null,
    alternativeTitles: draft.alternativeTitles ?? [],
    year: draft.year,
    cover: null,
    banner: null,
    genres: draft.genres ?? [],
    tags: draft.tags ?? [],
    synopsis: 'Registro fictício para demonstrar o AniWiki. Este não é um anime real.',
    studio: draft.studio ?? null,
    classification: draft.classification ?? null,
    releaseStatus: draft.releaseStatus ?? 'finished',
    communityRating: {
      score: draft.score === undefined ? null : draft.score,
      source: null,
      updatedAt: draft.score == null ? null : '2026-01-15',
    },
    personal: {
      status: 'planned',
      rating: null,
      favorite: false,
      currentSeason: draft.seasons[0]?.number ?? null,
      preferredPlatform: null,
      notes: '',
      dropReason: null,
      rewatchCount: 0,
      startedAt: null,
      completedAt: null,
      updatedAt: null,
      ...draft.personal,
    },
    links: draft.links ?? [],
    seasons: draft.seasons,
    example: true,
  };
}

const animes: Anime[] = [
  make({
    id: 'aurora-de-kirin',
    title: 'Aurora de Kirin (exemplo)',
    originalTitle: 'Kirin no Aurora',
    alternativeTitles: ['Kirin Dawn'],
    year: 2022,
    genres: ['Fantasia', 'Aventura'],
    studio: 'Estúdio Lume',
    classification: '12',
    score: 8.4,
    personal: {
      status: 'watching',
      favorite: true,
      currentSeason: 1,
      preferredPlatform: 'Lumen',
      rating: 9,
      notes: 'Exemplo: episódios 1 e 2 assistidos.',
      startedAt: '2026-01-10',
      updatedAt: '2026-02-01',
    },
    links: [link('Nuvem', 'aurora')],
    seasons: [
      season(1, 12, [1, 2], 'regular', {
        links: [link('Orbe', 'aurora/t1')],
        episodes: [episode(3, [link('Lumen', 'aurora/t1e3', { preferred: true })])],
      }),
      season(2, 12, []),
      season(3, 1, [], 'special'),
    ],
  }),
  make({
    id: 'aco-e-cerejeira',
    title: 'Aço e Cerejeira (exemplo)',
    year: 2019,
    genres: ['Drama'],
    studio: 'Casa Norte',
    classification: '14',
    score: 7.1,
    personal: { status: 'completed', completedAt: '2024-08-01', currentSeason: 1 },
    seasons: [season(1, 12, all(12))],
  }),
  make({
    id: 'arvore-de-sal',
    title: 'Árvore de Sal (exemplo)',
    year: 2009,
    genres: ['Fantasia', 'Drama'],
    studio: 'Ateliê Sul',
    classification: '12',
    score: 9.1,
    personal: { status: 'completed', favorite: true, completedAt: '2025-11-02' },
    seasons: [season(1, 32, all(32)), season(2, 32, all(32))],
  }),
  make({
    id: 'bruma-de-vidro',
    title: 'Bruma de Vidro (exemplo)',
    year: 2007,
    genres: ['Mistério'],
    studio: 'Casa Norte',
    score: 6.2,
    personal: { status: 'paused', currentSeason: 1, updatedAt: '2023-05-09' },
    seasons: [season(1, 51, all(10))],
  }),
  make({
    id: 'cinzas-do-farol',
    title: 'Cinzas do Farol (exemplo)',
    year: 2020,
    genres: ['Drama'],
    studio: 'Estúdio Lume',
    score: null,
    seasons: [season(1, 13, [])],
  }),
  make({
    id: 'duna-de-papel',
    title: 'Duna de Papel (exemplo)',
    year: 2011,
    genres: ['Aventura', 'Fantasia'],
    studio: 'Ateliê Sul',
    classification: 'Livre',
    score: 9,
    personal: { status: 'watching', currentSeason: 2, updatedAt: '2026-04-02' },
    seasons: [
      season(1, 25, all(25)),
      season(2, 25, all(10), 'regular', { links: [link('Lumen', 'duna/t2', { preferred: true })] }),
      season(3, 25, []),
      season(4, 25, []),
    ],
  }),
  make({
    id: 'eter-partido',
    title: 'Éter Partido (exemplo)',
    year: 2018,
    genres: ['Ficção científica'],
    studio: 'Estúdio Lume',
    score: 8,
    personal: { status: 'rewatching', rewatchCount: 1, currentSeason: 2, rating: 8 },
    seasons: [season(1, 12, all(12)), season(2, 12, [1])],
  }),
  make({
    id: 'fio-de-ambar',
    title: 'Fio de Âmbar (exemplo)',
    year: 2023,
    genres: ['Drama', 'Fantasia'],
    studio: 'Casa Norte',
    score: 7.8,
    personal: { status: 'watching', currentSeason: 1, rating: 8, updatedAt: '2026-03-12' },
    links: [link('Nuvem', 'fio', { preferred: true })],
    seasons: [season(1, 12, [1, 2])],
  }),
  make({
    id: 'galeao-sem-norte',
    title: 'Galeão sem Norte (exemplo)',
    year: 2008,
    genres: ['Aventura'],
    studio: 'Ateliê Sul',
    score: 8.8,
    personal: { status: 'completed', completedAt: '2022-01-20' },
    seasons: [season(1, 25, all(25)), season(2, 25, all(25))],
  }),
  make({
    id: 'harpa-de-sal',
    title: 'Harpa de Sal (exemplo)',
    year: 2015,
    genres: ['Drama'],
    studio: 'Casa Norte',
    score: 7.5,
    personal: { status: 'dropped', dropReason: 'Exemplo de abandono.', rating: 4, currentSeason: 1 },
    seasons: [season(1, 13, all(4)), season(2, 13, [])],
  }),
  make({
    id: 'ilha-dos-relogios',
    title: 'Ilha dos Relógios (exemplo)',
    year: 2021,
    genres: ['Mistério', 'Fantasia'],
    studio: 'Estúdio Lume',
    score: 6.9,
    personal: { status: 'watching', currentSeason: 1 },
    seasons: [season(1, 12, [])],
  }),
  make({
    id: 'jardim-invertido',
    title: 'Jardim Invertido (exemplo)',
    year: 2014,
    genres: ['Fantasia'],
    studio: 'Ateliê Sul',
    classification: 'Livre',
    score: 8.2,
    personal: { status: 'completed', completedAt: '2021-07-07' },
    seasons: [season(1, 1, [1], 'film')],
  }),
  make({
    id: 'kai-do-porto',
    title: 'Kai do Porto (exemplo)',
    year: 2017,
    genres: ['Ação'],
    studio: 'Casa Norte',
    score: 7,
    seasons: [season(1, 3, [], 'ova')],
  }),
  make({
    id: 'lume-de-inverno',
    title: 'Lume de Inverno (exemplo)',
    year: 2024,
    genres: ['Fantasia', 'Drama'],
    studio: 'Estúdio Lume',
    classification: '12',
    score: 9.2,
    personal: {
      status: 'watching',
      favorite: true,
      currentSeason: 1,
      preferredPlatform: 'Orbe',
      rating: 9.5,
      updatedAt: '2026-06-01',
    },
    seasons: [season(1, 12, [1, 2, 3, 4], 'regular', { links: [link('Orbe', 'lume/t1', { preferred: true })] })],
  }),
  make({
    id: 'mare-submersa',
    title: 'Maré Submersa (exemplo)',
    year: 2004,
    genres: ['Drama', 'Mistério'],
    studio: 'Ateliê Sul',
    classification: '16',
    score: 9.5,
    personal: { status: 'completed', favorite: true, completedAt: '2020-02-02' },
    seasons: [season(1, 74, all(74))],
  }),
  make({
    id: 'nevoa-de-cobalto',
    title: 'Névoa de Cobalto (exemplo)',
    year: 2025,
    genres: ['Mistério'],
    studio: 'Casa Norte',
    releaseStatus: 'airing',
    score: null,
    personal: { status: 'waiting', currentSeason: 1 },
    seasons: [season(1, null, [])],
  }),
  make({
    id: 'orbe-quebrado',
    title: 'Orbe Quebrado (exemplo)',
    year: 2013,
    genres: ['Ação', 'Fantasia'],
    studio: 'Estúdio Lume',
    score: 8.1,
    seasons: [season(1, 25, [])],
  }),
  make({
    id: 'ponte-de-osso',
    title: 'Ponte de Osso (exemplo)',
    year: 2006,
    genres: ['Mistério'],
    studio: 'Ateliê Sul',
    score: 8.6,
    personal: { status: 'completed', completedAt: '2019-09-09' },
    seasons: [season(1, 37, all(37))],
  }),
  make({
    id: 'rosa-de-ferrugem',
    title: 'Rosa de Ferrugem (exemplo)',
    year: 1998,
    genres: ['Ficção científica', 'Ação'],
    studio: 'Casa Norte',
    score: 8.9,
    personal: { status: 'completed', favorite: true, completedAt: '2018-04-04' },
    seasons: [season(1, 26, all(26))],
  }),
  make({
    id: 'selo-de-vidro',
    title: 'Selo de Vidro (exemplo)',
    year: 2010,
    genres: ['Fantasia'],
    studio: 'Estúdio Lume',
    score: 7.4,
    seasons: [season(1, 12, [])],
  }),
  make({
    id: 'trilho-lunar',
    title: 'Trilho Lunar (exemplo)',
    year: 2019,
    genres: ['Aventura', 'Fantasia'],
    tags: ['Isekai'],
    studio: 'Ateliê Sul',
    score: 8.3,
    seasons: [season(1, 12, []), season(2, 12, [])],
  }),
  make({
    id: 'ultimo-sino',
    title: 'Último Sino (exemplo)',
    year: 2001,
    genres: ['Drama'],
    studio: 'Casa Norte',
    score: 6.5,
    personal: { status: 'paused', currentSeason: 1 },
    seasons: [season(1, 26, all(6))],
  }),
  make({
    id: 'vale-sem-eco',
    title: 'Vale sem Eco (exemplo)',
    year: 2020,
    genres: ['Fantasia', 'Aventura'],
    tags: ['Isekai'],
    studio: 'Estúdio Lume',
    score: 7.9,
    personal: { status: 'watching', currentSeason: 1, rating: 9, updatedAt: '2026-05-05' },
    seasons: [season(1, 12, [1])],
  }),
  make({
    id: 'zenite-azul',
    title: 'Zênite Azul (exemplo)',
    year: 2012,
    genres: ['Ficção científica'],
    studio: 'Ateliê Sul',
    score: 8,
    seasons: [season(1, 12, [])],
  }),
  make({
    id: 'sete-portoes',
    title: '7 Portões (exemplo)',
    year: 2016,
    genres: ['Mistério', 'Ação'],
    studio: 'Casa Norte',
    score: 7.2,
    personal: { status: 'watching', currentSeason: 1 },
    links: [link('Orbe', 'sete-portoes')],
    seasons: [season(1, 12, all(5))],
  }),
  make({
    id: 'fragmento',
    title: '#Fragmento (exemplo)',
    year: 2022,
    genres: ['Comédia'],
    studio: 'Estúdio Lume',
    score: 6,
    seasons: [season(1, 6, [])],
  }),
];

async function main() {
  const root = path.resolve('public/data/animes');
  const force = process.argv.includes('--force');
  const existing = (await readdir(root, { recursive: true })).filter(name => typeof name === 'string' && name.endsWith('.json'));
  if (existing.length > 0 && !force) {
    console.log('Já existem JSON de anime. Nada foi substituído.');
    return;
  }
  for (const anime of animes) {
    const folder = letterOf(anime.title) === '#' ? 'hash' : letterOf(anime.title).toLowerCase();
    const dest = path.join(root, folder, `${anime.id}.json`);
    if (!force) {
      try {
        await readFile(dest, 'utf8');
        continue;
      } catch {
        // arquivo novo
      }
    }
    await mkdir(path.dirname(dest), { recursive: true });
    await writeFile(dest, `${JSON.stringify(anime, null, 2)}\n`);
  }
  console.log(`${animes.length} exemplos gravados em ${root}`);
}

main().catch(error => {
  console.error(error);
  process.exitCode = 1;
});

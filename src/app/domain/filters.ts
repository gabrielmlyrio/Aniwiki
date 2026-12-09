import type { CatalogAnime, CatalogFilters, LetterGroup, PersonalStatus, ReleaseStatus, Settings, SmartCollection, SortKey } from './models';
import { LETTERS, PERSONAL_STATUSES, RELEASE_STATUSES, SORT_KEYS } from './models';
import { compareTitle, fold } from './text';

export function defaultFilters(): CatalogFilters {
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
    sort: 'az',
  };
}

type RangeKey =
  | 'yearMin' | 'yearMax'
  | 'episodeMin' | 'episodeMax'
  | 'seasonMin' | 'seasonMax'
  | 'ratingMin' | 'ratingMax'
  | 'personalRatingMin' | 'personalRatingMax';

const RANGE_LABELS: [RangeKey, RangeKey, string][] = [
  ['yearMin', 'yearMax', 'Ano'],
  ['episodeMin', 'episodeMax', 'Episódios'],
  ['seasonMin', 'seasonMax', 'Temporadas'],
  ['ratingMin', 'ratingMax', 'Avaliação geral'],
  ['personalRatingMin', 'personalRatingMax', 'Avaliação pessoal'],
];

export function invalidRanges(filters: CatalogFilters): string[] {
  const invalid: string[] = [];
  for (const [minKey, maxKey, label] of RANGE_LABELS) {
    const min = filters[minKey];
    const max = filters[maxKey];
    if (typeof min === 'number' && typeof max === 'number' && min > max) {
      invalid.push(label);
    }
  }
  return invalid;
}

export function effectiveFilters(filters: CatalogFilters): CatalogFilters {
  const next: CatalogFilters = { ...filters };
  for (const [minKey, maxKey] of RANGE_LABELS) {
    const min = next[minKey];
    const max = next[maxKey];
    if (typeof min === 'number' && typeof max === 'number' && min > max) {
      next[minKey] = null;
      next[maxKey] = null;
    }
  }
  return next;
}

function inRange(value: number | null, min: number | null, max: number | null): boolean {
  if (min == null && max == null) {
    return true;
  }
  if (value == null) {
    return false;
  }
  if (min != null && value < min) {
    return false;
  }
  if (max != null && value > max) {
    return false;
  }
  return true;
}

function overlaps(selected: string[], values: string[]): boolean {
  if (selected.length === 0) {
    return true;
  }
  return selected.some(item => values.includes(item));
}

function matchesQuery(anime: CatalogAnime, query: string): boolean {
  const fields = [anime.title, anime.originalTitle ?? '', ...anime.alternativeTitles];
  return fields.some(field => fold(field).includes(query));
}

export function filterAnimes(animes: CatalogAnime[], filters: CatalogFilters): CatalogAnime[] {
  const active = effectiveFilters(filters);
  const query = fold(active.query.trim());
  return animes.filter(anime => {
    if (query && !matchesQuery(anime, query)) {
      return false;
    }
    if (!inRange(anime.year, active.yearMin, active.yearMax)) {
      return false;
    }
    if (!inRange(anime.regularEpisodeCount, active.episodeMin, active.episodeMax)) {
      return false;
    }
    if (!inRange(anime.regularSeasonCount, active.seasonMin, active.seasonMax)) {
      return false;
    }
    if (!inRange(anime.communityRating.score, active.ratingMin, active.ratingMax)) {
      return false;
    }
    if (!inRange(anime.personal.rating, active.personalRatingMin, active.personalRatingMax)) {
      return false;
    }
    if (!overlaps(active.genres, anime.genres)) {
      return false;
    }
    if (!overlaps(active.tags, anime.tags)) {
      return false;
    }
    if (active.personalStatuses.length > 0 && !active.personalStatuses.includes(anime.personal.status)) {
      return false;
    }
    if (active.releaseStatuses.length > 0 && !active.releaseStatuses.includes(anime.releaseStatus)) {
      return false;
    }
    if (!overlaps(active.platforms, anime.platforms)) {
      return false;
    }
    if (!overlaps(active.languages, anime.languages)) {
      return false;
    }
    if (active.studios.length > 0 && (anime.studio == null || !active.studios.includes(anime.studio))) {
      return false;
    }
    if (active.favorite && !anime.personal.favorite) {
      return false;
    }
    return true;
  });
}

export function isAlphaSort(sort: SortKey): boolean {
  return sort === 'az' || sort === 'za';
}

export function groupByLetter(items: CatalogAnime[], sort: 'az' | 'za'): LetterGroup[] {
  const letters = sort === 'za'
    ? [...LETTERS.filter(letter => letter !== '#').reverse(), '#']
    : [...LETTERS];
  const buckets = new Map<string, CatalogAnime[]>();
  for (const item of items) {
    const bucket = buckets.get(item.letter) ?? [];
    bucket.push(item);
    buckets.set(item.letter, bucket);
  }
  const direction = sort === 'za' ? -1 : 1;
  return letters.filter(letter => buckets.has(letter)).map(letter => ({
    letter,
    items: [...(buckets.get(letter) ?? [])].sort((a, b) => direction * compareTitle(a, b)),
  }));
}

function numericValue(anime: CatalogAnime, sort: SortKey): number | null {
  switch (sort) {
    case 'rating':
      return anime.communityRating.score;
    case 'personalRating':
      return anime.personal.rating;
    case 'year':
      return anime.year;
    case 'episodes':
      return anime.regularEpisodeCount;
    case 'seasons':
      return anime.regularSeasonCount;
    case 'updated': {
      const time = anime.personal.updatedAt ? Date.parse(anime.personal.updatedAt) : Number.NaN;
      return Number.isFinite(time) ? time : null;
    }
    default:
      return null;
  }
}

function sortFlat(items: CatalogAnime[], sort: SortKey): CatalogAnime[] {
  return [...items].sort((a, b) => {
    const left = numericValue(a, sort);
    const right = numericValue(b, sort);
    if (left == null && right != null) {
      return 1;
    }
    if (right == null && left != null) {
      return -1;
    }
    if (left != null && right != null && left !== right) {
      return right - left;
    }
    return compareTitle(a, b);
  });
}

export function orderCatalog(items: CatalogAnime[], sort: SortKey): CatalogAnime[] {
  if (sort === 'az' || sort === 'za') {
    return groupByLetter(items, sort).flatMap(group => group.items);
  }
  return sortFlat(items, sort);
}

function readNumber(value: string | string[] | null | undefined): number | null {
  const raw = Array.isArray(value) ? value[0] : value;
  if (raw == null || raw.trim() === '') {
    return null;
  }
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function readList(value: string | string[] | null | undefined): string[] {
  const raw = Array.isArray(value) ? value.join(',') : value;
  if (!raw) {
    return [];
  }
  return raw.split(',').map(item => item.trim()).filter(item => item !== '');
}

function isPersonalStatus(value: string): value is PersonalStatus {
  return (PERSONAL_STATUSES as readonly string[]).includes(value);
}

function isReleaseStatus(value: string): value is ReleaseStatus {
  return (RELEASE_STATUSES as readonly string[]).includes(value);
}

export function isSortKey(value: string | null | undefined): value is SortKey {
  return !!value && (SORT_KEYS as readonly string[]).includes(value);
}

export function paramsToFilters(params: Record<string, string | string[] | null | undefined>): CatalogFilters {
  const filters = defaultFilters();
  const query = Array.isArray(params['q']) ? params['q'][0] : params['q'];
  filters.query = query ?? '';
  filters.yearMin = readNumber(params['ymin']);
  filters.yearMax = readNumber(params['ymax']);
  filters.episodeMin = readNumber(params['emin']);
  filters.episodeMax = readNumber(params['emax']);
  filters.seasonMin = readNumber(params['smin']);
  filters.seasonMax = readNumber(params['smax']);
  filters.ratingMin = readNumber(params['rmin']);
  filters.ratingMax = readNumber(params['rmax']);
  filters.personalRatingMin = readNumber(params['pmin']);
  filters.personalRatingMax = readNumber(params['pmax']);
  filters.genres = readList(params['g']);
  filters.tags = readList(params['tag']);
  filters.personalStatuses = readList(params['st']).filter(isPersonalStatus);
  filters.releaseStatuses = readList(params['rs']).filter(isReleaseStatus);
  filters.platforms = readList(params['pl']);
  filters.languages = readList(params['lang']);
  filters.studios = readList(params['studio']);
  filters.favorite = (Array.isArray(params['fav']) ? params['fav'][0] : params['fav']) === '1';
  const sort = Array.isArray(params['sort']) ? params['sort'][0] : params['sort'];
  filters.sort = isSortKey(sort) ? sort : 'az';
  return filters;
}

export function filtersToParams(filters: CatalogFilters): Record<string, string> {
  const params: Record<string, string> = {};
  const put = (key: string, value: number | null) => {
    if (value != null) {
      params[key] = String(value);
    }
  };
  if (filters.query.trim()) {
    params['q'] = filters.query;
  }
  put('ymin', filters.yearMin);
  put('ymax', filters.yearMax);
  put('emin', filters.episodeMin);
  put('emax', filters.episodeMax);
  put('smin', filters.seasonMin);
  put('smax', filters.seasonMax);
  put('rmin', filters.ratingMin);
  put('rmax', filters.ratingMax);
  put('pmin', filters.personalRatingMin);
  put('pmax', filters.personalRatingMax);
  if (filters.genres.length) {
    params['g'] = filters.genres.join(',');
  }
  if (filters.tags.length) {
    params['tag'] = filters.tags.join(',');
  }
  if (filters.personalStatuses.length) {
    params['st'] = filters.personalStatuses.join(',');
  }
  if (filters.releaseStatuses.length) {
    params['rs'] = filters.releaseStatuses.join(',');
  }
  if (filters.platforms.length) {
    params['pl'] = filters.platforms.join(',');
  }
  if (filters.languages.length) {
    params['lang'] = filters.languages.join(',');
  }
  if (filters.studios.length) {
    params['studio'] = filters.studios.join(',');
  }
  if (filters.favorite) {
    params['fav'] = '1';
  }
  if (filters.sort !== 'az') {
    params['sort'] = filters.sort;
  }
  return params;
}

export function hasActiveFilters(filters: CatalogFilters): boolean {
  const blank = defaultFilters();
  return JSON.stringify(filters) !== JSON.stringify(blank);
}

export function applyPreset(preset: Partial<CatalogFilters>): CatalogFilters {
  return { ...defaultFilters(), ...preset };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isCollection(value: unknown): value is SmartCollection {
  if (!isRecord(value)) {
    return false;
  }
  return typeof value['id'] === 'string' && typeof value['name'] === 'string' && isRecord(value['filters']);
}

export function parseSettings(value: unknown): Settings {
  const record = isRecord(value) ? value : {};
  const collections = Array.isArray(record['collections']) ? record['collections'].filter(isCollection) : [];
  return {
    version: typeof record['version'] === 'string' ? record['version'] : '0.1.0',
    signature: typeof record['signature'] === 'string' ? record['signature'] : 'Made by Lyrio',
    collections: collections.map(collection => ({
      id: collection.id,
      name: collection.name,
      filters: collection.filters,
    })),
  };
}

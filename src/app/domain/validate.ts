import type { Anime, Episode, PersonalStatus, ReleaseStatus, Season, SeasonType, WatchLink } from './models';
import { PERSONAL_STATUSES, RELEASE_STATUSES, SEASON_TYPES } from './models';
import { safeHttpUrl } from './links';

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))?$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function validDate(value: unknown): boolean {
  if (value == null) {
    return true;
  }
  return typeof value === 'string' && DATE.test(value) && Number.isFinite(Date.parse(value));
}

function validScore(value: unknown): value is number | null {
  return value == null || (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 10);
}

function validImage(value: unknown): boolean {
  if (value == null) {
    return true;
  }
  if (typeof value !== 'string' || value.trim() === '' || value.includes('..')) {
    return false;
  }
  if (value.startsWith('assets/')) {
    return true;
  }
  return safeHttpUrl(value)?.startsWith('https://') ?? false;
}

function readLink(value: unknown, path: string, errors: string[]): WatchLink | null {
  if (!isRecord(value)) {
    errors.push(`${path}: link inválido`);
    return null;
  }
  if (typeof value['platform'] !== 'string' || value['platform'].trim() === '') {
    errors.push(`${path}: plataforma obrigatória`);
  }
  if (typeof value['url'] !== 'string' || !safeHttpUrl(value['url'])) {
    errors.push(`${path}: url precisa ser HTTP ou HTTPS`);
  }
  if (typeof value['preferred'] !== 'boolean') {
    errors.push(`${path}: preferred precisa ser boolean`);
  }
  const optionalText = ['language', 'quality', 'accessType'] as const;
  for (const key of optionalText) {
    const field = value[key];
    if (field != null && typeof field !== 'string') {
      errors.push(`${path}: ${key} inválido`);
    }
  }
  for (const key of ['dubbed', 'subtitled'] as const) {
    const field = value[key];
    if (field != null && typeof field !== 'boolean') {
      errors.push(`${path}: ${key} inválido`);
    }
  }
  if (errors.some(error => error.startsWith(`${path}:`))) {
    return null;
  }
  return {
    platform: value['platform'] as string,
    url: value['url'] as string,
    language: (value['language'] as string | null | undefined) ?? null,
    dubbed: (value['dubbed'] as boolean | null | undefined) ?? null,
    subtitled: (value['subtitled'] as boolean | null | undefined) ?? null,
    quality: (value['quality'] as string | null | undefined) ?? null,
    accessType: (value['accessType'] as string | null | undefined) ?? null,
    preferred: value['preferred'] as boolean,
  };
}

function readLinks(value: unknown, path: string, errors: string[]): WatchLink[] {
  if (!Array.isArray(value)) {
    errors.push(`${path}: links precisa ser uma lista`);
    return [];
  }
  return value.flatMap((item, index) => {
    const link = readLink(item, `${path}[${index}]`, errors);
    return link ? [link] : [];
  });
}

export function parseAnime(value: unknown, path = 'anime'): { anime: Anime | null; errors: string[] } {
  const errors: string[] = [];
  if (!isRecord(value)) {
    return { anime: null, errors: [`${path}: registro inválido`] };
  }
  if (typeof value['id'] !== 'string' || !ID.test(value['id'])) {
    errors.push(`${path}: id estável em kebab-case é obrigatório`);
  }
  if (typeof value['title'] !== 'string' || value['title'].trim() === '') {
    errors.push(`${path}: título obrigatório`);
  }
  if (!isRecord(value['personal'])) {
    errors.push(`${path}: personal é obrigatório`);
  }
  if (!Array.isArray(value['seasons'])) {
    errors.push(`${path}: seasons é obrigatório`);
  }
  if (errors.length > 0) {
    return { anime: null, errors };
  }

  const personal = value['personal'] as Record<string, unknown>;
  const status = personal['status'];
  if (typeof status !== 'string' || !(PERSONAL_STATUSES as readonly string[]).includes(status)) {
    errors.push(`${path}: status pessoal inválido`);
  }
  if (typeof personal['favorite'] !== 'boolean') {
    errors.push(`${path}: favorite precisa ser boolean`);
  }
  if (!validScore(personal['rating'])) {
    errors.push(`${path}: nota pessoal fora de 0 a 10`);
  }
  if (personal['rewatchCount'] != null && (!Number.isInteger(personal['rewatchCount']) || Number(personal['rewatchCount']) < 0)) {
    errors.push(`${path}: rewatchCount inválido`);
  }
  for (const key of ['startedAt', 'completedAt', 'updatedAt'] as const) {
    if (!validDate(personal[key])) {
      errors.push(`${path}: ${key} não está em data ISO`);
    }
  }
  if (personal['notes'] != null && typeof personal['notes'] !== 'string') {
    errors.push(`${path}: notes inválido`);
  }
  if (personal['dropReason'] != null && typeof personal['dropReason'] !== 'string') {
    errors.push(`${path}: dropReason inválido`);
  }
  if (personal['preferredPlatform'] != null && typeof personal['preferredPlatform'] !== 'string') {
    errors.push(`${path}: preferredPlatform inválido`);
  }
  if (personal['currentSeason'] != null && !Number.isInteger(personal['currentSeason'])) {
    errors.push(`${path}: currentSeason inválido`);
  }

  const releaseStatus = (value['releaseStatus'] as string | undefined) ?? 'unknown';
  if (!(RELEASE_STATUSES as readonly string[]).includes(releaseStatus)) {
    errors.push(`${path}: releaseStatus inválido`);
  }
  if (value['year'] != null && (!Number.isInteger(value['year']) || Number(value['year']) < 1900)) {
    errors.push(`${path}: ano inválido`);
  }
  if (!validImage(value['cover']) || !validImage(value['banner'])) {
    errors.push(`${path}: imagem precisa ser assets/ local ou HTTPS`);
  }
  const rating = isRecord(value['communityRating']) ? value['communityRating'] : {};
  if (!validScore(rating['score'])) {
    errors.push(`${path}: nota geral fora de 0 a 10`);
  }
  if (rating['source'] != null && typeof rating['source'] !== 'string') {
    errors.push(`${path}: fonte da nota inválida`);
  }
  if (!validDate(rating['updatedAt'])) {
    errors.push(`${path}: data da nota geral inválida`);
  }

  const stringList = (key: string): string[] => {
    const list = value[key];
    if (list == null) {
      return [];
    }
    if (!Array.isArray(list) || list.some(item => typeof item !== 'string')) {
      errors.push(`${path}: ${key} precisa ser uma lista de texto`);
      return [];
    }
    return list as string[];
  };

  const seasons: Season[] = [];
  const seasonIds = new Set<string>();
  const seasonNumbers = new Set<number>();
  for (const [index, rawSeason] of (value['seasons'] as unknown[]).entries()) {
    const seasonPath = `${path}.seasons[${index}]`;
    if (!isRecord(rawSeason)) {
      errors.push(`${seasonPath}: temporada inválida`);
      continue;
    }
    const number = rawSeason['number'];
    const type = rawSeason['type'];
    if (typeof rawSeason['id'] !== 'string' || rawSeason['id'].trim() === '') {
      errors.push(`${seasonPath}: id obrigatório`);
    } else if (seasonIds.has(rawSeason['id'])) {
      errors.push(`${seasonPath}: id de temporada duplicado`);
    } else {
      seasonIds.add(rawSeason['id']);
    }
    if (!Number.isInteger(number) || Number(number) < 1) {
      errors.push(`${seasonPath}: número inválido`);
    } else if (seasonNumbers.has(number as number)) {
      errors.push(`${seasonPath}: número de temporada duplicado`);
    } else {
      seasonNumbers.add(number as number);
    }
    if (typeof type !== 'string' || !(SEASON_TYPES as readonly string[]).includes(type)) {
      errors.push(`${seasonPath}: tipo inválido`);
    }
    const total = rawSeason['totalEpisodes'];
    if (total != null && (!Number.isInteger(total) || Number(total) < 1)) {
      errors.push(`${seasonPath}: totalEpisodes desconhecido deve ser null, não zero`);
    }
    if (!Array.isArray(rawSeason['watchedEpisodeNumbers'])) {
      errors.push(`${seasonPath}: watchedEpisodeNumbers precisa ser uma lista`);
    } else {
      const watched = rawSeason['watchedEpisodeNumbers'];
      const seen = new Set<number>();
      for (const episodeNumber of watched) {
        if (!Number.isInteger(episodeNumber) || episodeNumber < 1) {
          errors.push(`${seasonPath}: progresso contém episódio inválido`);
          break;
        }
        if (seen.has(episodeNumber)) {
          errors.push(`${seasonPath}: episódio ${episodeNumber} repetido no progresso`);
          break;
        }
        seen.add(episodeNumber);
        if (typeof total === 'number' && episodeNumber > total) {
          errors.push(`${seasonPath}: progresso ${episodeNumber} passa de ${total}`);
          break;
        }
      }
    }
    const episodes: Episode[] = [];
    const episodeIds = new Set<string>();
    const episodeNumbers = new Set<number>();
    if (!Array.isArray(rawSeason['episodes'])) {
      errors.push(`${seasonPath}: episodes precisa ser uma lista`);
    } else {
      for (const [episodeIndex, rawEpisode] of rawSeason['episodes'].entries()) {
        const episodePath = `${seasonPath}.episodes[${episodeIndex}]`;
        if (!isRecord(rawEpisode)) {
          errors.push(`${episodePath}: episódio inválido`);
          continue;
        }
        if (typeof rawEpisode['id'] !== 'string' || episodeIds.has(rawEpisode['id'])) {
          errors.push(`${episodePath}: id de episódio ausente ou duplicado`);
        } else {
          episodeIds.add(rawEpisode['id']);
        }
        if (!Number.isInteger(rawEpisode['number']) || episodeNumbers.has(rawEpisode['number'] as number)) {
          errors.push(`${episodePath}: número de episódio inválido ou duplicado`);
        } else {
          episodeNumbers.add(rawEpisode['number'] as number);
        }
        episodes.push({
          id: String(rawEpisode['id'] ?? ''),
          number: Number(rawEpisode['number']),
          title: typeof rawEpisode['title'] === 'string' ? rawEpisode['title'] : null,
          links: readLinks(rawEpisode['links'] ?? [], `${episodePath}.links`, errors),
        });
      }
    }
    seasons.push({
      id: String(rawSeason['id'] ?? ''),
      number: Number(number),
      type: (typeof type === 'string' ? type : 'regular') as SeasonType,
      title: typeof rawSeason['title'] === 'string' ? rawSeason['title'] : null,
      totalEpisodes: typeof total === 'number' ? total : null,
      watchedEpisodeNumbers: Array.isArray(rawSeason['watchedEpisodeNumbers'])
        ? [...rawSeason['watchedEpisodeNumbers'] as number[]]
        : [],
      links: readLinks(rawSeason['links'] ?? [], `${seasonPath}.links`, errors),
      episodes,
    });
  }

  if (errors.length > 0) {
    return { anime: null, errors };
  }

  const anime: Anime = {
    ...(isRecord(value['imported']) ? { imported: value['imported'] as unknown as Anime['imported'] } : {}),
    id: value['id'] as string,
    title: (value['title'] as string).trim(),
    originalTitle: typeof value['originalTitle'] === 'string' ? value['originalTitle'] : null,
    alternativeTitles: stringList('alternativeTitles'),
    year: typeof value['year'] === 'number' ? value['year'] : null,
    cover: typeof value['cover'] === 'string' ? value['cover'] : null,
    banner: typeof value['banner'] === 'string' ? value['banner'] : null,
    genres: stringList('genres'),
    tags: stringList('tags'),
    synopsis: typeof value['synopsis'] === 'string' ? value['synopsis'] : null,
    studio: typeof value['studio'] === 'string' ? value['studio'] : null,
    classification: typeof value['classification'] === 'string' ? value['classification'] : null,
    releaseStatus: releaseStatus as ReleaseStatus,
    communityRating: {
      score: typeof rating['score'] === 'number' ? rating['score'] : null,
      source: typeof rating['source'] === 'string' ? rating['source'] : null,
      updatedAt: typeof rating['updatedAt'] === 'string' ? rating['updatedAt'] : null,
    },
    personal: {
      status: status as PersonalStatus,
      rating: typeof personal['rating'] === 'number' ? personal['rating'] : null,
      favorite: personal['favorite'] as boolean,
      currentSeason: typeof personal['currentSeason'] === 'number' ? personal['currentSeason'] : null,
      preferredPlatform: typeof personal['preferredPlatform'] === 'string' ? personal['preferredPlatform'] : null,
      notes: typeof personal['notes'] === 'string' ? personal['notes'] : '',
      dropReason: typeof personal['dropReason'] === 'string' ? personal['dropReason'] : null,
      rewatchCount: typeof personal['rewatchCount'] === 'number' ? personal['rewatchCount'] : 0,
      startedAt: typeof personal['startedAt'] === 'string' ? personal['startedAt'] : null,
      completedAt: typeof personal['completedAt'] === 'string' ? personal['completedAt'] : null,
      updatedAt: typeof personal['updatedAt'] === 'string' ? personal['updatedAt'] : null,
    },
    links: readLinks(value['links'] ?? [], `${path}.links`, errors),
    seasons,
    ...(value['example'] === true ? { example: true } : {}),
  };
  if (errors.length > 0) {
    return { anime: null, errors };
  }
  return { anime, errors };
}

export function parseLibrary(entries: { path: string; value: unknown }[]): { animes: Anime[]; errors: string[] } {
  const errors: string[] = [];
  const animes: Anime[] = [];
  const seen = new Map<string, string>();
  for (const entry of entries) {
    const parsed = parseAnime(entry.value, entry.path);
    errors.push(...parsed.errors);
    if (!parsed.anime) {
      continue;
    }
    const previous = seen.get(parsed.anime.id);
    if (previous) {
      errors.push(`${entry.path}: id duplicado "${parsed.anime.id}" (também em ${previous})`);
      continue;
    }
    seen.set(parsed.anime.id, entry.path);
    animes.push(parsed.anime);
  }
  return { animes, errors };
}

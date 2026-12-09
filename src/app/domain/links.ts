import type { Anime, CatalogAnime, WatchLink } from './models';

export interface ResolvedLink {
  available: boolean;
  url: string | null;
  platform: string | null;
  level: 'episode' | 'season' | 'anime' | 'none';
  seasonNumber: number | null;
  episodeNumber: number | null;
  language: string | null;
  dubbed: boolean | null;
  subtitled: boolean | null;
  quality: string | null;
  accessType: string | null;
  preferred: boolean;
}

export interface LinkCard {
  platform: string;
  url: string;
  scope: string;
  seasonNumber: number | null;
  episodeNumber: number | null;
  language: string | null;
  dubbed: boolean | null;
  subtitled: boolean | null;
  quality: string | null;
  accessType: string | null;
  preferred: boolean;
}

export function safeHttpUrl(url: string | null | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.href;
  } catch {
    return null;
  }
}

function rank(link: WatchLink, preferredPlatform: string | null): number {
  let score = 0;
  if (preferredPlatform && link.platform === preferredPlatform) {
    score += 4;
  }
  if (link.preferred) {
    score += 2;
  }
  return score;
}

function pick(links: WatchLink[], preferredPlatform: string | null): WatchLink | null {
  const valid = links.filter(link => safeHttpUrl(link.url));
  valid.sort((a, b) => rank(b, preferredPlatform) - rank(a, preferredPlatform)
    || a.platform.localeCompare(b.platform, 'pt-BR'));
  return valid[0] ?? null;
}

function resolved(link: WatchLink, level: ResolvedLink['level'], seasonNumber: number | null, episodeNumber: number | null): ResolvedLink {
  return {
    available: true,
    url: safeHttpUrl(link.url),
    platform: link.platform,
    level,
    seasonNumber,
    episodeNumber,
    language: link.language,
    dubbed: link.dubbed,
    subtitled: link.subtitled,
    quality: link.quality,
    accessType: link.accessType,
    preferred: link.preferred,
  };
}

function unavailable(seasonNumber: number | null, episodeNumber: number | null): ResolvedLink {
  return {
    available: false,
    url: null,
    platform: null,
    level: 'none',
    seasonNumber,
    episodeNumber,
    language: null,
    dubbed: null,
    subtitled: null,
    quality: null,
    accessType: null,
    preferred: false,
  };
}

export function resolveWatchLink(anime: Anime, seasonNumber: number, episodeNumber: number): ResolvedLink {
  const preferred = anime.personal.preferredPlatform;
  const season = anime.seasons.find(item => item.number === seasonNumber);
  const episode = season?.episodes.find(item => item.number === episodeNumber);
  const episodeLink = episode ? pick(episode.links, preferred) : null;
  if (episodeLink) {
    return resolved(episodeLink, 'episode', seasonNumber, episodeNumber);
  }
  const seasonLink = season ? pick(season.links, preferred) : null;
  if (seasonLink) {
    return resolved(seasonLink, 'season', seasonNumber, episodeNumber);
  }
  const general = pick(anime.links, preferred);
  if (general) {
    return resolved(general, 'anime', seasonNumber, episodeNumber);
  }
  return unavailable(seasonNumber, episodeNumber);
}

export function cardWatchLink(anime: CatalogAnime): ResolvedLink {
  if (anime.nextEpisode) {
    return resolveWatchLink(anime, anime.nextEpisode.seasonNumber, anime.nextEpisode.episodeNumber);
  }
  const general = pick(anime.links, anime.personal.preferredPlatform);
  if (general) {
    return resolved(general, 'anime', null, null);
  }
  return unavailable(null, null);
}

export function listLinkCards(anime: Anime): LinkCard[] {
  const preferredPlatform = anime.personal.preferredPlatform;
  const cards: LinkCard[] = [];
  const push = (link: WatchLink, scope: string, seasonNumber: number | null, episodeNumber: number | null) => {
    const url = safeHttpUrl(link.url);
    if (!url) {
      return;
    }
    cards.push({
      platform: link.platform,
      url,
      scope,
      seasonNumber,
      episodeNumber,
      language: link.language,
      dubbed: link.dubbed,
      subtitled: link.subtitled,
      quality: link.quality,
      accessType: link.accessType,
      preferred: link.preferred || (!!preferredPlatform && link.platform === preferredPlatform),
    });
  };
  for (const link of anime.links) {
    push(link, 'Anime inteiro', null, null);
  }
  for (const season of [...anime.seasons].sort((a, b) => a.number - b.number)) {
    for (const link of season.links) {
      push(link, `Temporada ${season.number}`, season.number, null);
    }
    for (const episode of [...season.episodes].sort((a, b) => a.number - b.number)) {
      for (const link of episode.links) {
        push(link, `Temporada ${season.number} · Episódio ${episode.number}`, season.number, episode.number);
      }
    }
  }
  cards.sort((a, b) => Number(b.preferred) - Number(a.preferred) || a.platform.localeCompare(b.platform, 'pt-BR'));
  return cards;
}

export interface ContinueState {
  label: string;
  url: string | null;
  platform: string | null;
  pending: boolean;
}

export function continueState(anime: CatalogAnime): ContinueState {
  if (!anime.nextEpisode) {
    const waiting = anime.releaseStatus === 'airing' || anime.personal.status === 'waiting';
    return {
      label: waiting ? 'Sem episódio pendente cadastrado' : 'Nada pendente',
      url: null,
      platform: null,
      pending: false,
    };
  }
  const link = resolveWatchLink(anime, anime.nextEpisode.seasonNumber, anime.nextEpisode.episodeNumber);
  return {
    label: `Continuar · T${anime.nextEpisode.seasonNumber} E${anime.nextEpisode.episodeNumber}`,
    url: link.url,
    platform: link.platform,
    pending: true,
  };
}

export function audioLabel(link: { dubbed: boolean | null; subtitled: boolean | null; language: string | null }): string {
  const parts: string[] = [];
  if (link.language) {
    parts.push(link.language);
  }
  if (link.subtitled) {
    parts.push('legenda');
  }
  if (link.dubbed) {
    parts.push('dublagem');
  }
  return parts.join(' · ') || 'Áudio não informado';
}

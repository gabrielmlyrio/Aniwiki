import type { Anime, AnimeDraft, CatalogAnime, Season } from './models';
import { FORMAT_LABEL, letterOf } from './text';

export function nextInSeason(season: Season): number | null {
  const watched = new Set(season.watchedEpisodeNumbers);
  if (season.totalEpisodes == null) {
    if (watched.size === 0) {
      return 1;
    }
    const max = Math.max(...watched);
    for (let number = 1; number <= max; number += 1) {
      if (!watched.has(number)) {
        return number;
      }
    }
    return max + 1;
  }
  for (let number = 1; number <= season.totalEpisodes; number += 1) {
    if (!watched.has(number)) {
      return number;
    }
  }
  return null;
}

export function nextEpisodeOf(anime: Anime): CatalogAnime['nextEpisode'] {
  const seasons = [...anime.seasons].sort((a, b) => a.number - b.number);
  if (seasons.length === 0) {
    return null;
  }
  const start = anime.personal.currentSeason;
  const ordered = start == null
    ? seasons
    : [...seasons.filter(season => season.number >= start), ...seasons.filter(season => season.number < start)];
  for (const season of ordered) {
    const episodeNumber = nextInSeason(season);
    if (episodeNumber != null) {
      return { seasonNumber: season.number, episodeNumber, seasonType: season.type };
    }
  }
  return null;
}

export function regularEpisodeCount(anime: Anime): number | null {
  const seasons = anime.seasons.filter(season => season.type === 'regular');
  if (seasons.length === 0) {
    return 0;
  }
  if (seasons.some(season => season.totalEpisodes == null)) {
    return null;
  }
  return seasons.reduce((sum, season) => sum + (season.totalEpisodes ?? 0), 0);
}

export function watchedRegularCount(anime: Anime): number {
  return anime.seasons.filter(season => season.type === 'regular').reduce((sum, season) => {
    const unique = new Set(season.watchedEpisodeNumbers);
    if (season.totalEpisodes == null) {
      return sum + unique.size;
    }
    let count = 0;
    for (const number of unique) {
      if (number >= 1 && number <= season.totalEpisodes) {
        count += 1;
      }
    }
    return sum + count;
  }, 0);
}

function collectLinks(anime: Anime) {
  return [
    ...anime.links,
    ...anime.seasons.flatMap(season => [...season.links, ...season.episodes.flatMap(episode => episode.links)]),
  ];
}

export function enrich(anime: Anime): CatalogAnime {
  const links = collectLinks(anime);
  const extraFormats = [...new Set(
    anime.seasons.filter(season => season.type !== 'regular').map(season => FORMAT_LABEL[season.type]),
  )];
  return {
    ...anime,
    letter: letterOf(anime.title),
    regularSeasonCount: anime.seasons.filter(season => season.type === 'regular').length,
    regularEpisodeCount: regularEpisodeCount(anime),
    extraFormats,
    watchedRegularCount: watchedRegularCount(anime),
    nextEpisode: nextEpisodeOf(anime),
    platforms: [...new Set(links.map(link => link.platform))].sort((a, b) => a.localeCompare(b, 'pt-BR')),
    languages: [...new Set(links.map(link => link.language).filter((language): language is string => !!language))]
      .sort((a, b) => a.localeCompare(b, 'pt-BR')),
  };
}

export function pickContinue(animes: CatalogAnime[]): CatalogAnime | null {
  const options = animes.filter(anime =>
    (anime.personal.status === 'watching' || anime.personal.status === 'rewatching') && anime.nextEpisode,
  );
  options.sort((a, b) => {
    if (a.personal.favorite !== b.personal.favorite) {
      return a.personal.favorite ? -1 : 1;
    }
    const left = a.communityRating.score;
    const right = b.communityRating.score;
    if (left == null && right != null) {
      return 1;
    }
    if (right == null && left != null) {
      return -1;
    }
    if (left != null && right != null && left !== right) {
      return right - left;
    }
    return a.id.localeCompare(b.id, 'pt-BR');
  });
  return options[0] ?? null;
}

export function toFile(anime: Anime): Anime {
  return {
    id: anime.id,
    title: anime.title,
    originalTitle: anime.originalTitle,
    alternativeTitles: [...anime.alternativeTitles],
    year: anime.year,
    cover: anime.cover,
    banner: anime.banner,
    genres: [...anime.genres],
    tags: [...anime.tags],
    synopsis: anime.synopsis,
    studio: anime.studio,
    classification: anime.classification,
    releaseStatus: anime.releaseStatus,
    communityRating: { ...anime.communityRating },
    personal: { ...anime.personal },
    links: anime.links.map(link => ({ ...link })),
    seasons: anime.seasons.map(season => ({
      ...season,
      watchedEpisodeNumbers: [...season.watchedEpisodeNumbers],
      links: season.links.map(link => ({ ...link })),
      episodes: season.episodes.map(episode => ({
        ...episode,
        links: episode.links.map(link => ({ ...link })),
      })),
    })),
    ...(anime.example ? { example: true } : {}),
  };
}

export function mergeDraft(anime: Anime, draft: AnimeDraft | null): Anime {
  const file = toFile(anime);
  if (!draft) {
    return file;
  }
  return {
    ...file,
    personal: {
      ...file.personal,
      ...draft.personal,
      updatedAt: draft.updatedAt,
    },
    seasons: file.seasons.map(season => {
      const override = draft.seasons?.find(item => item.number === season.number);
      if (!override) {
        return season;
      }
      return { ...season, watchedEpisodeNumbers: [...override.watchedEpisodeNumbers] };
    }),
  };
}

export function exportAnime(anime: Anime, draft: AnimeDraft | null): string {
  return `${JSON.stringify(mergeDraft(anime, draft), null, 2)}\n`;
}

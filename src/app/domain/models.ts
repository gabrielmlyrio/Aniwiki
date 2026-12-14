export const PERSONAL_STATUSES = [
  'planned',
  'watching',
  'completed',
  'paused',
  'dropped',
  'waiting',
  'rewatching',
] as const;

export type PersonalStatus = (typeof PERSONAL_STATUSES)[number];

export const RELEASE_STATUSES = ['airing', 'finished', 'upcoming', 'unknown'] as const;
export type ReleaseStatus = (typeof RELEASE_STATUSES)[number];

export const SEASON_TYPES = ['regular', 'film', 'ova', 'special'] as const;
export type SeasonType = (typeof SEASON_TYPES)[number];

export const SORT_KEYS = [
  'az',
  'za',
  'rating',
  'personalRating',
  'year',
  'episodes',
  'seasons',
  'updated',
] as const;

export type SortKey = (typeof SORT_KEYS)[number];

export const LETTERS = [
  'A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M',
  'N', 'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'W', 'X', 'Y', 'Z', '#',
] as const;

export type Letter = (typeof LETTERS)[number];

export interface CommunityRating {
  score: number | null;
  source: string | null;
  updatedAt: string | null;
}

export interface Personal {
  status: PersonalStatus;
  rating: number | null;
  favorite: boolean;
  currentSeason: number | null;
  preferredPlatform: string | null;
  notes: string;
  dropReason: string | null;
  rewatchCount: number;
  startedAt: string | null;
  completedAt: string | null;
  updatedAt: string | null;
}

export interface WatchLink {
  platform: string;
  url: string;
  language: string | null;
  dubbed: boolean | null;
  subtitled: boolean | null;
  quality: string | null;
  accessType: string | null;
  preferred: boolean;
}

export interface Episode {
  id: string;
  number: number;
  title: string | null;
  links: WatchLink[];
}

export interface Season {
  id: string;
  number: number;
  type: SeasonType;
  title: string | null;
  totalEpisodes: number | null;
  watchedEpisodeNumbers: number[];
  links: WatchLink[];
  episodes: Episode[];
}

export interface Anime {
  imported?: {
    number: number;
    reportedSeasons: string;
    reportedEpisodes: string;
    rank: number | null;
    history: number | null;
    animation: number | null;
    soundtrack: number | null;
    writer: string | null;
    googleApproval: string | null;
    audio: string | null;
    language: string | null;
    subtitle: string | null;
    viewerRatings: number;
    comments: number;
    updates: string[];
    releaseDates: { season: string; date: string; episodes: string }[];
  };
  id: string;
  title: string;
  originalTitle: string | null;
  alternativeTitles: string[];
  year: number | null;
  cover: string | null;
  banner: string | null;
  genres: string[];
  tags: string[];
  synopsis: string | null;
  studio: string | null;
  classification: string | null;
  releaseStatus: ReleaseStatus;
  communityRating: CommunityRating;
  personal: Personal;
  links: WatchLink[];
  seasons: Season[];
  example?: boolean;
}

export interface NextEpisode {
  seasonNumber: number;
  episodeNumber: number;
  seasonType: SeasonType;
}

export interface CatalogAnime extends Anime {
  letter: string;
  regularSeasonCount: number;
  regularEpisodeCount: number | null;
  extraFormats: string[];
  watchedRegularCount: number;
  nextEpisode: NextEpisode | null;
  platforms: string[];
  languages: string[];
}

export interface SeasonDraft {
  number: number;
  watchedEpisodeNumbers: number[];
}

export interface AnimeDraft {
  personal?: Partial<Personal>;
  seasons?: SeasonDraft[];
  updatedAt: string;
}

export interface CatalogFilters {
  query: string;
  yearMin: number | null;
  yearMax: number | null;
  episodeMin: number | null;
  episodeMax: number | null;
  seasonMin: number | null;
  seasonMax: number | null;
  ratingMin: number | null;
  ratingMax: number | null;
  personalRatingMin: number | null;
  personalRatingMax: number | null;
  genres: string[];
  tags: string[];
  personalStatuses: PersonalStatus[];
  releaseStatuses: ReleaseStatus[];
  platforms: string[];
  languages: string[];
  studios: string[];
  favorite: boolean;
  sort: SortKey;
}

export interface SmartCollection {
  id: string;
  name: string;
  filters: Partial<CatalogFilters>;
}

export interface Settings {
  version: string;
  signature: string;
  collections: SmartCollection[];
}

export interface CatalogFile {
  generated: true;
  animes: unknown[];
}

export interface LetterGroup {
  letter: string;
  items: CatalogAnime[];
}

import type { CatalogAnime, PersonalStatus, ReleaseStatus } from './models';

export const STATUS_LABEL: Record<PersonalStatus, string> = {
  planned: 'Quero ver',
  watching: 'Assistindo',
  completed: 'Concluído',
  paused: 'Pausado',
  dropped: 'Abandonado',
  waiting: 'Aguardando',
  rewatching: 'Reassistindo',
};

export const RELEASE_LABEL: Record<ReleaseStatus, string> = {
  airing: 'Em exibição',
  finished: 'Finalizado',
  upcoming: 'Previsto',
  unknown: 'Não informado',
};

export const FORMAT_LABEL = {
  regular: 'Temporada',
  film: 'Filme',
  ova: 'OVA',
  special: 'Especial',
} as const;

export function fold(value: string): string {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLocaleLowerCase('pt-BR');
}

export function letterOf(title: string): string {
  const stripped = title.trim().normalize('NFD').replace(/\p{M}/gu, '');
  const first = stripped.charAt(0).toLocaleUpperCase('pt-BR');
  return /^[A-Z]$/.test(first) ? first : '#';
}

export function compareTitle(a: { title: string; id: string }, b: { title: string; id: string }): number {
  const byTitle = a.title.localeCompare(b.title, 'pt-BR', { sensitivity: 'base' });
  if (byTitle !== 0) {
    return byTitle;
  }
  return a.id.localeCompare(b.id, 'pt-BR');
}

export function formatScore(score: number | null): string {
  if (score == null) {
    return 'Sem avaliação';
  }
  return score.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export function episodeLabel(count: number | null): string {
  if (count == null) {
    return 'episódios não informados';
  }
  return count === 1 ? '1 episódio' : `${count} episódios`;
}

export function seasonLabel(count: number): string {
  return count === 1 ? '1 temporada' : `${count} temporadas`;
}

export function countLabel(count: number): string {
  return count === 1 ? '1 anime' : `${count} animes`;
}

export function cardFacts(anime: CatalogAnime): string {
  const year = anime.year == null ? 'Ano não informado' : String(anime.year);
  if (anime.imported) {
    return `${year} · ${anime.imported.reportedEpisodes} episódios · ${anime.imported.reportedSeasons} temporada(s)`;
  }
  if (anime.regularSeasonCount === 0 && anime.extraFormats.length > 0) {
    return `${year} · ${anime.extraFormats.join(' · ')}`;
  }
  return `${year} · ${episodeLabel(anime.regularEpisodeCount)} · ${seasonLabel(anime.regularSeasonCount)}`;
}

export function sectionId(letter: string): string {
  return letter === '#' ? 'letra-hash' : `letra-${letter}`;
}

export function placeholderStyle(id: string): string {
  let hash = 0;
  for (const char of id) {
    hash = (hash * 33 + char.charCodeAt(0)) >>> 0;
  }
  const hue = 270 + (hash % 55);
  return `linear-gradient(160deg, hsl(${hue} 62% 46%), #160d27 72%)`;
}

export function uniqueSorted(values: string[]): string[] {
  return [...new Set(values.filter(value => value.trim() !== ''))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}

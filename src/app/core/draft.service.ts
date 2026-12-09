import { Injectable, signal } from '@angular/core';
import type { Anime, AnimeDraft } from '../domain/models';
import { mergeDraft } from '../domain/progress';

const KEY = 'aniwiki.progress-drafts';

@Injectable({ providedIn: 'root' })
export class DraftService {
  readonly drafts = signal<Record<string, AnimeDraft>>(this.read());

  get(id: string): AnimeDraft | null {
    return this.drafts()[id] ?? null;
  }

  clear(id: string) {
    const next = { ...this.drafts() };
    delete next[id];
    this.persist(next);
  }

  toggleEpisode(anime: Anime, seasonNumber: number, episode: number) {
    const merged = mergeDraft(anime, this.get(anime.id));
    const season = merged.seasons.find(item => item.number === seasonNumber);
    if (!season) {
      return;
    }
    const watched = new Set(season.watchedEpisodeNumbers);
    if (watched.has(episode)) {
      watched.delete(episode);
    } else {
      watched.add(episode);
    }
    this.writeSeason(anime.id, seasonNumber, [...watched].sort((a, b) => a - b));
  }

  markThrough(anime: Anime, seasonNumber: number, episode: number) {
    const season = anime.seasons.find(item => item.number === seasonNumber);
    if (!season || episode < 1) {
      return;
    }
    const limit = season.totalEpisodes == null ? episode : Math.min(episode, season.totalEpisodes);
    this.writeSeason(anime.id, seasonNumber, Array.from({ length: limit }, (_, index) => index + 1));
  }

  private writeSeason(id: string, seasonNumber: number, watched: number[]) {
    const current = this.get(id);
    const seasons = [...(current?.seasons ?? [])];
    const index = seasons.findIndex(item => item.number === seasonNumber);
    const entry = { number: seasonNumber, watchedEpisodeNumbers: watched };
    if (index >= 0) {
      seasons[index] = entry;
    } else {
      seasons.push(entry);
    }
    this.persist({
      ...this.drafts(),
      [id]: { personal: current?.personal, seasons, updatedAt: new Date().toISOString() },
    });
  }

  private persist(next: Record<string, AnimeDraft>) {
    this.drafts.set(next);
    localStorage.setItem(KEY, JSON.stringify(next));
  }

  private read(): Record<string, AnimeDraft> {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) {
        return {};
      }
      const parsed = JSON.parse(raw) as Record<string, AnimeDraft>;
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch {
      return {};
    }
  }
}

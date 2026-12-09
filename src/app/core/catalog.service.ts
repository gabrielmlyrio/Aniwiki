import { Injectable, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { forkJoin } from 'rxjs';
import type { CatalogAnime, CatalogFile, Settings } from '../domain/models';
import { parseSettings } from '../domain/filters';
import { enrich } from '../domain/progress';
import { parseLibrary } from '../domain/validate';

const EMPTY_SETTINGS: Settings = { version: '0.1.0', signature: 'Made by Lyrio', collections: [] };

export interface LibraryState {
  status: 'loading' | 'ready' | 'error';
  animes: CatalogAnime[];
  settings: Settings;
  message: string | null;
}

@Injectable({ providedIn: 'root' })
export class CatalogService {
  private readonly http = inject(HttpClient);
  readonly state = signal<LibraryState>({
    status: 'loading',
    animes: [],
    settings: EMPTY_SETTINGS,
    message: null,
  });

  constructor() {
    forkJoin({
      catalog: this.http.get<CatalogFile>('data/catalog.json'),
      settings: this.http.get<unknown>('data/settings.json'),
    }).subscribe({
      next: ({ catalog, settings }) => {
        const parsed = parseLibrary((catalog.animes ?? []).map((value, index) => ({
          path: `catalog[${index}]`,
          value,
        })));
        this.state.set({
          status: 'ready',
          animes: parsed.animes.map(anime => enrich(anime)),
          settings: parseSettings(settings),
          message: parsed.errors.length > 0 ? 'Alguns registros do catálogo foram ignorados.' : null,
        });
      },
      error: () => {
        this.state.set({
          status: 'error',
          animes: [],
          settings: EMPTY_SETTINGS,
          message: 'Não foi possível ler o catálogo. Rode npm start para gerar os dados.',
        });
      },
    });
  }
}

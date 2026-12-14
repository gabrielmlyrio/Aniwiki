import { Component, ElementRef, AfterViewChecked, AfterViewInit, NgZone, OnDestroy, OnInit, ViewChild, computed, effect, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, ParamMap, Router } from '@angular/router';
import type { CatalogFilters } from '../domain/models';
import { LETTERS } from '../domain/models';
import {
  applyPreset,
  defaultFilters,
  filterAnimes,
  filtersToParams,
  groupByLetter,
  hasActiveFilters,
  invalidRanges,
  isAlphaSort,
  isSortKey,
  orderCatalog,
  paramsToFilters,
} from '../domain/filters';
import { pickContinue } from '../domain/progress';
import { continueState } from '../domain/links';
import { countLabel, sectionId, uniqueSorted } from '../domain/text';
import { CatalogService } from '../core/catalog.service';
import { CatalogController } from '../core/catalog-controller';
import { ViewState } from '../core/view-state';
import { AnimeCardComponent } from './anime-card.component';
import type { CatalogAnime, SmartCollection } from '../domain/models';

const BATCH = 12;

function toRecord(map: ParamMap): Record<string, string> {
  const record: Record<string, string> = {};
  for (const key of map.keys) {
    const value = map.get(key);
    if (value != null) {
      record[key] = value;
    }
  }
  return record;
}

@Component({
  selector: 'app-catalog',
  imports: [AnimeCardComponent],
  templateUrl: './catalog.component.html',
})
export class CatalogComponent implements OnInit, AfterViewInit, AfterViewChecked, OnDestroy {
  private readonly catalog = inject(CatalogService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly controller = inject(CatalogController);
  private readonly view = inject(ViewState);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly zone = inject(NgZone);
  private scroller: HTMLElement | null = null;
  private observer: IntersectionObserver | null = null;
  private watching: HTMLElement | null = null;
  private onScroll = () => this.syncActive();

  @ViewChild('sentinel') sentinel?: ElementRef<HTMLElement>;

  protected readonly letters = LETTERS;
  protected readonly filters = signal<CatalogFilters>(defaultFilters());
  protected readonly filtersOpen = signal(false);
  protected readonly activeChips = computed(() => {
    const f = this.filters();
    const chips: { label: string; patch: Partial<CatalogFilters> }[] = [];
    if (f.query) chips.push({ label: `Busca: ${f.query}`, patch: { query: '' } });
    if (f.favorite) chips.push({ label: 'Favoritos', patch: { favorite: false } });
    const ranges = [
      ['Ano', 'yearMin', 'yearMax'], ['Episódios', 'episodeMin', 'episodeMax'],
      ['Temporadas', 'seasonMin', 'seasonMax'], ['Nota geral', 'ratingMin', 'ratingMax'],
      ['Nota pessoal', 'personalRatingMin', 'personalRatingMax'],
    ] as const;
    for (const [label, min, max] of ranges) {
      if (f[min] !== null || f[max] !== null) {
        chips.push({ label: `${label}: ${f[min] ?? 'qualquer'} – ${f[max] ?? 'sem limite'}`, patch: { [min]: null, [max]: null } });
      }
    }
    const lists = [
      ['Gênero', 'genres'], ['Tag', 'tags'], ['Status', 'personalStatuses'],
      ['Plataforma', 'platforms'], ['Estúdio', 'studios'],
      ['Idioma', 'languages'], ['Lançamento', 'releaseStatuses'],
    ] as const;
    for (const [label, key] of lists) {
      for (const value of f[key]) {
        chips.push({ label: `${label}: ${key === 'personalStatuses' ? this.statusLabel(value) : value}`, patch: { [key]: f[key].filter(item => item !== value) } });
      }
    }
    return chips;
  });
  protected readonly visibleCount = signal(BATCH);
  protected readonly state = this.catalog.state;
  protected readonly countLabel = countLabel;
  protected readonly episodeShortcuts = [
    { label: '1–12', min: 1, max: 12 },
    { label: '13–24', min: 13, max: 24 },
    { label: '25–50', min: 25, max: 50 },
    { label: '51–100', min: 51, max: 100 },
    { label: '101+', min: 101, max: null as number | null },
  ];
  protected readonly seasonShortcuts = [
    { label: '1', min: 1, max: 1 },
    { label: '2', min: 2, max: 2 },
    { label: '3', min: 3, max: 3 },
    { label: '4', min: 4, max: 4 },
    { label: '5+', min: 5, max: null as number | null },
  ];

  protected readonly animes = computed(() => this.state().animes);
  protected readonly filtered = computed(() => filterAnimes(this.animes(), this.filters()));
  protected readonly ordered = computed(() => orderCatalog(this.filtered(), this.filters().sort));
  protected readonly visible = computed(() => this.ordered().slice(0, this.visibleCount()));
  protected readonly alpha = computed(() => isAlphaSort(this.filters().sort));
  protected readonly groups = computed(() => this.alpha()
    ? groupByLetter(this.visible(), this.filters().sort === 'za' ? 'za' : 'az')
    : []);
  protected readonly invalid = computed(() => invalidRanges(this.filters()));
  protected readonly showBanner = computed(() => !hasActiveFilters(this.filters()));
  protected readonly featured = computed(() => pickContinue(this.animes()));
  protected readonly featuredContinue = computed(() => {
    const anime = this.featured();
    return anime ? continueState(anime) : null;
  });
  protected readonly examplesOnly = computed(() => this.animes().length > 0 && this.animes().every(anime => anime.example));
  protected readonly importedLibrary = computed(() => this.animes().some(anime => !!anime.imported));
  protected readonly genreOptions = computed(() => uniqueSorted(this.animes().flatMap(anime => anime.genres)));
  protected readonly tagOptions = computed(() => uniqueSorted(this.animes().flatMap(anime => anime.tags)));
  protected readonly platformOptions = computed(() => uniqueSorted(this.animes().flatMap(anime => anime.platforms)));
  protected readonly studioOptions = computed(() => uniqueSorted(this.animes().flatMap(anime => anime.studio ? [anime.studio] : [])));
  protected readonly statusOptions = ['planned', 'watching', 'completed', 'paused', 'dropped', 'waiting', 'rewatching'] as const;

  constructor() {
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(map => {
      const next = paramsToFilters(toRecord(map));
      const changed = JSON.stringify(next) !== JSON.stringify(this.filters());
      this.filters.set(next);
      if (this.view.restore) {
        this.visibleCount.set(Math.max(BATCH, this.view.visibleCount));
        const top = this.view.scrollTop;
        this.view.restore = false;
        this.scrollTo(top);
      } else if (changed) {
        this.visibleCount.set(BATCH);
        this.scrollTo(0);
      }
    });

    effect(() => {
      const letter = this.controller.pending();
      if (!letter || this.state().status !== 'ready') {
        return;
      }
      this.controller.pending.set(null);
      queueMicrotask(() => this.jumpTo(letter));
    });
  }

  ngOnInit() {
    this.controller.register(letter => this.jumpTo(letter));
  }

  ngAfterViewInit() {
    this.scroller = this.host.nativeElement.parentElement;
    this.scroller?.addEventListener('scroll', this.onScroll, { passive: true });
    this.attachSentinel();
    this.syncActive();
  }

  ngAfterViewChecked() {
    this.attachSentinel();
  }

  private attachSentinel() {
    const sentinel = this.sentinel?.nativeElement;
    if (!this.scroller || !sentinel || this.watching === sentinel) {
      return;
    }
    this.observer?.disconnect();
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) {
        this.zone.run(() => this.loadMore());
      }
    }, { root: this.scroller, rootMargin: '600px' });
    this.observer.observe(sentinel);
    this.watching = sentinel;
  }

  ngOnDestroy() {
    this.controller.clear();
    this.observer?.disconnect();
    this.scroller?.removeEventListener('scroll', this.onScroll);
  }

  protected sectionId(letter: string) {
    return sectionId(letter);
  }

  protected open(anime: CatalogAnime) {
    this.view.save(this.scroller?.scrollTop ?? 0, this.visibleCount());
    if (this.scroller) {
      this.scroller.scrollTop = 0;
    }
    void this.router.navigate(['/anime', anime.id], { queryParamsHandling: 'preserve' });
  }

  protected jumpTo(letter: string) {
    if (!this.alpha()) {
      return;
    }
    const index = this.ordered().findIndex(anime => anime.letter === letter);
    if (index < 0) {
      return;
    }
    this.visibleCount.set(Math.max(this.visibleCount(), index + BATCH));
    this.controller.active.set(letter);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      document.getElementById(sectionId(letter))?.scrollIntoView({ block: 'start', behavior: 'auto' });
    }));
  }

  protected step(direction: -1 | 1) {
    const sort = this.filters().sort === 'za' ? 'za' : 'az';
    const present = groupByLetter(this.filtered(), sort).map(group => group.letter);
    if (present.length === 0) {
      return;
    }
    const current = this.controller.active() ?? present[0];
    const index = Math.max(0, present.indexOf(current));
    const next = present[index + direction];
    if (next) {
      this.jumpTo(next);
    }
  }

  protected top() {
    this.scrollTo(0);
  }

  protected onSearch(event: Event) {
    this.commit({ query: (event.target as HTMLInputElement).value });
  }

  protected onNumber(field: 'yearMin' | 'yearMax' | 'episodeMin' | 'episodeMax' | 'seasonMin' | 'seasonMax' | 'ratingMin' | 'ratingMax' | 'personalRatingMin' | 'personalRatingMax', event: Event) {
    const raw = (event.target as HTMLInputElement).value.trim();
    const parsed = raw === '' ? null : Number(raw);
    this.commit({ [field]: parsed != null && Number.isFinite(parsed) ? parsed : null });
  }

  protected onSort(event: Event) {
    const value = (event.target as HTMLSelectElement).value;
    if (isSortKey(value)) {
      this.commit({ sort: value });
    }
  }

  protected setEpisodes(min: number, max: number | null) {
    this.commit({ episodeMin: min, episodeMax: max });
  }

  protected setSeasons(min: number, max: number | null) {
    this.commit({ seasonMin: min, seasonMax: max });
  }

  protected toggleGenre(genre: string) {
    this.commit({ genres: this.toggle(this.filters().genres, genre) });
  }

  protected toggleTag(tag: string) {
    this.commit({ tags: this.toggle(this.filters().tags, tag) });
  }

  protected toggleStatus(status: CatalogFilters['personalStatuses'][number]) {
    const current = this.filters().personalStatuses;
    const next = current.includes(status) ? current.filter(item => item !== status) : [...current, status];
    this.commit({ personalStatuses: next });
  }

  protected togglePlatform(platform: string) {
    this.commit({ platforms: this.toggle(this.filters().platforms, platform) });
  }

  protected toggleStudio(studio: string) {
    this.commit({ studios: this.toggle(this.filters().studios, studio) });
  }

  protected toggleFavorite() {
    this.commit({ favorite: !this.filters().favorite });
  }

  protected applyCollection(collection: SmartCollection) {
    this.view.restore = false;
    void this.router.navigate(['/legacy'], { queryParams: filtersToParams(applyPreset(collection.filters)) });
  }

  protected clear() {
    this.view.restore = false;
    void this.router.navigate(['/legacy']);
  }

  protected removeChip(patch: Partial<CatalogFilters>) {
    this.commit(patch);
  }

  protected statusLabel(status: string) {
    const labels: Record<string, string> = {
      planned: 'Quero ver',
      watching: 'Assistindo',
      completed: 'Concluído',
      paused: 'Pausado',
      dropped: 'Abandonado',
      waiting: 'Aguardando',
      rewatching: 'Reassistindo',
    };
    return labels[status] ?? status;
  }

  private commit(patch: Partial<CatalogFilters>) {
    this.view.restore = false;
    const next = { ...this.filters(), ...patch };
    void this.router.navigate([], { queryParams: filtersToParams(next), replaceUrl: true });
  }

  private toggle(list: string[], value: string): string[] {
    return list.includes(value) ? list.filter(item => item !== value) : [...list, value];
  }

  private loadMore() {
    if (this.visibleCount() >= this.ordered().length) {
      return;
    }
    this.visibleCount.update(value => value + BATCH);
    requestAnimationFrame(() => {
      const sentinel = this.sentinel?.nativeElement;
      const root = this.scroller;
      if (!sentinel || !root || this.visibleCount() >= this.ordered().length) {
        return;
      }
      const rootBox = root.getBoundingClientRect();
      const box = sentinel.getBoundingClientRect();
      const stillNear = box.top <= rootBox.bottom + 600 && box.bottom >= rootBox.top - 600;
      if (stillNear) {
        this.loadMore();
      }
    });
  }

  private scrollTo(top: number) {
    requestAnimationFrame(() => requestAnimationFrame(() => {
      if (this.scroller) {
        this.scroller.scrollTop = top;
      }
    }));
  }

  private syncActive() {
    if (!this.scroller || !this.alpha()) {
      this.controller.active.set(null);
      return;
    }
    const headers = [...this.scroller.querySelectorAll<HTMLElement>('[data-letter-heading]')];
    if (headers.length === 0) {
      return;
    }
    const bar = this.scroller.querySelector('.filters');
    const offset = (bar?.getBoundingClientRect().height ?? 0) + 12;
    const rootTop = this.scroller.getBoundingClientRect().top;
    let current = headers[0].dataset['letterHeading'] ?? null;
    for (const header of headers) {
      if (header.getBoundingClientRect().top - rootTop <= offset) {
        current = header.dataset['letterHeading'] ?? current;
      }
    }
    this.controller.active.set(current);
  }
}

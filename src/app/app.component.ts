import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map, startWith } from 'rxjs';
import { LETTERS, type PersonalStatus } from './domain/models';
import { effectiveFilters, filterAnimes, filtersToParams, hasActiveFilters, isAlphaSort, paramsToFilters } from './domain/filters';
import { continueState } from './domain/links';
import { pickContinue } from './domain/progress';
import { CatalogService } from './core/catalog.service';
import { CatalogController } from './core/catalog-controller';
import { ViewState } from './core/view-state';
import { CommunityService } from './community/community.service';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink],
  templateUrl: './app.component.html',
})
export class AppComponent {
  protected readonly community = inject(CommunityService);
  protected readonly hubMode = computed(() => !this.url().startsWith('/legacy') && !this.url().startsWith('/anime/'));
  protected readonly hubPath = computed(() => this.url().split('?')[0]);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly controller = inject(CatalogController);
  private readonly view = inject(ViewState);

  protected readonly letters = LETTERS;
  protected readonly sidebarOpen = signal(false);
  protected readonly collapsed = signal(this.readCollapsed());
  protected readonly state = this.catalog.state;
  protected readonly active = this.controller.active;
  private readonly url = toSignal(
    this.router.events.pipe(startWith(null), map(() => this.router.url)),
    { initialValue: this.router.url },
  );
  protected readonly filters = computed(() => paramsToFilters(this.router.parseUrl(this.url()).queryParams));
  protected readonly counts = computed(() => {
    const map = new Map<string, number>();
    for (const letter of LETTERS) {
      map.set(letter, 0);
    }
    for (const anime of filterAnimes(this.state().animes, effectiveFilters(this.filters()))) {
      map.set(anime.letter, (map.get(anime.letter) ?? 0) + 1);
    }
    return map;
  });
  protected readonly navDisabled = computed(() => !isAlphaSort(this.filters().sort));
  protected readonly featured = computed(() => pickContinue(this.state().animes));
  protected readonly featuredContinue = computed(() => {
    const anime = this.featured();
    return anime ? continueState(anime) : null;
  });

  protected home() {
    this.view.restore = false;
    this.sidebarOpen.set(false);
  }

  protected focusCatalog() { document.getElementById('catalogo')?.focus(); }

  protected shortcut() {
    this.view.restore = false;
    this.sidebarOpen.set(false);
  }

  protected onSearch(event: Event) {
    const query = (event.target as HTMLInputElement).value;
    this.view.restore = false;
    void this.router.navigate(['/legacy'], {
      queryParams: filtersToParams({ ...this.filters(), query }),
      replaceUrl: true,
    });
  }

  protected onLetter(letter: string) {
    if (this.navDisabled() || (this.counts().get(letter) ?? 0) === 0) {
      return;
    }
    this.sidebarOpen.set(false);
    const path = this.router.parseUrl(this.router.url).root.children['primary']?.segments.map(segment => segment.path).join('/') ?? '';
    if (path === 'legacy' && this.controller.jump(letter)) {
      return;
    }
    this.view.restore = false;
    this.controller.pending.set(letter);
    void this.router.navigate(['/legacy'], { queryParams: filtersToParams(this.filters()) });
  }

  protected linkActive(kind: 'home' | 'favorites' | 'watching'): boolean {
    const path = this.router.parseUrl(this.url()).root.children['primary']?.segments.map(segment => segment.path).join('/') ?? '';
    if (path !== 'legacy') {
      return false;
    }
    const filters = this.filters();
    if (kind === 'favorites') {
      return filters.favorite && filters.personalStatuses.length === 0;
    }
    if (kind === 'watching') {
      return filters.personalStatuses.length === 1 && filters.personalStatuses[0] === 'watching' && !filters.favorite;
    }
    return !hasActiveFilters(filters);
  }

  protected toggleBar() {
    this.collapsed.update(value => !value);
    localStorage.setItem('aniwiki.bar.collapsed', this.collapsed() ? '1' : '0');
  }

  protected watchingQuery(): { st: PersonalStatus } {
    return { st: 'watching' };
  }

  private readCollapsed(): boolean {
    try {
      return localStorage.getItem('aniwiki.bar.collapsed') === '1';
    } catch {
      return false;
    }
  }
}

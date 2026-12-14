import { Component, ElementRef, OnInit, computed, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import type { Anime, Season } from '../domain/models';
import { audioLabel, continueState, listLinkCards } from '../domain/links';
import { exportAnime, mergeDraft, enrich } from '../domain/progress';
import { RELEASE_LABEL, STATUS_LABEL, cardFacts, formatScore, placeholderStyle } from '../domain/text';
import { CatalogService } from '../core/catalog.service';
import { DraftService } from '../core/draft.service';
import { ViewState } from '../core/view-state';

@Component({
  selector: 'app-detail',
  templateUrl: './detail.component.html',
})
export class DetailComponent implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly catalog = inject(CatalogService);
  private readonly host = inject(ElementRef<HTMLElement>);
  protected readonly drafts = inject(DraftService);
  private readonly view = inject(ViewState);

  private readonly id = toSignal(this.route.paramMap.pipe(map(params => params.get('id'))), {
    initialValue: this.route.snapshot.paramMap.get('id'),
  });

  protected readonly state = this.catalog.state;
  protected readonly formatScore = formatScore;
  protected readonly statusLabel = STATUS_LABEL;
  protected readonly releaseLabel = RELEASE_LABEL;
  protected readonly audioLabel = audioLabel;
  protected readonly facts = cardFacts;
  protected readonly placeholderStyle = placeholderStyle;

  protected readonly anime = computed(() => this.state().animes.find(item => item.id === this.id()) ?? null);
  protected readonly cards = computed(() => {
    const anime = this.anime();
    return anime ? listLinkCards(anime) : [];
  });
  protected readonly next = computed(() => {
    const anime = this.anime();
    return anime ? continueState(anime) : null;
  });
  protected readonly preview = computed(() => {
    const anime = this.anime();
    if (!anime) {
      return null;
    }
    const draft = this.drafts.drafts()[anime.id] ?? null;
    return draft ? enrich(mergeDraft(anime, draft)) : null;
  });
  protected readonly exportText = computed(() => {
    const anime = this.anime();
    if (!anime) {
      return '';
    }
    return exportAnime(anime, this.drafts.drafts()[anime.id] ?? null);
  });

  ngOnInit() {
    queueMicrotask(() => this.host.nativeElement.parentElement?.scrollTo(0, 0));
  }

  protected back() {
    this.view.restore = true;
    void this.router.navigate(['/legacy'], { queryParams: this.route.snapshot.queryParams });
  }

  protected toggle(anime: Anime, seasonNumber: number, episode: number) {
    this.drafts.toggleEpisode(anime, seasonNumber, episode);
  }

  protected markThrough(anime: Anime, season: Season, event: Event) {
    const value = Number((event.target as HTMLInputElement).value);
    if (Number.isInteger(value) && value > 0) {
      this.drafts.markThrough(anime, season.number, value);
    }
  }

  protected watched(anime: Anime, seasonNumber: number, episode: number): boolean {
    const preview = this.preview();
    const source = preview ?? anime;
    const season = source.seasons.find(item => item.number === seasonNumber);
    return season?.watchedEpisodeNumbers.includes(episode) ?? false;
  }

  protected episodeNumbers(total: number): number[] {
    return Array.from({ length: total }, (_, index) => index + 1);
  }

  protected discard(id: string) {
    this.drafts.clear(id);
  }

  protected selectExport(area: HTMLTextAreaElement) {
    area.focus();
    area.select();
  }
}

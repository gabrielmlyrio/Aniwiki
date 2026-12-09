import { Component, computed, input, output } from '@angular/core';
import type { CatalogAnime } from '../domain/models';
import { cardWatchLink } from '../domain/links';
import { STATUS_LABEL, cardFacts, formatScore, placeholderStyle } from '../domain/text';

@Component({
  selector: 'app-anime-card',
  templateUrl: './anime-card.component.html',
  host: { class: 'card-host' },
})
export class AnimeCardComponent {
  readonly anime = input.required<CatalogAnime>();
  readonly open = output<CatalogAnime>();
  protected readonly facts = computed(() => cardFacts(this.anime()));
  protected readonly score = computed(() => formatScore(this.anime().communityRating.score));
  protected readonly status = computed(() => STATUS_LABEL[this.anime().personal.status]);
  protected readonly style = computed(() => placeholderStyle(this.anime().id));
  protected readonly watch = computed(() => cardWatchLink(this.anime()));
}

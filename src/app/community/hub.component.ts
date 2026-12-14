import { Component, computed, effect, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { CommunityService, type LibraryTitle } from './community.service';
import { fold } from '../domain/text';

@Component({ selector: 'app-hub', imports: [FormsModule, RouterLink], templateUrl: './hub.component.html' })
export class HubComponent {
  readonly community = inject(CommunityService);
  private readonly route = inject(ActivatedRoute);
  readonly page = signal('anime');
  readonly filterOpen = signal(false);
  readonly query = signal(''); readonly genre = signal(''); readonly studio = signal(''); readonly rank = signal('');
  readonly theme = signal('');
  readonly history = signal(''); readonly animation = signal(''); readonly soundtrack = signal(''); readonly releaseYear = signal('');
  readonly order = signal('az'); readonly electionYear = signal(2025);
  readonly years = Array.from({ length: 12 }, (_, i) => new Date().getFullYear() + 1 - i);
  readonly nameInput = signal(''); readonly commentInput: Record<string, string> = {};
  readonly commentErrors = signal('');
  readonly saving = signal(false);
  readonly formError = signal('');
  readonly form = this.emptyForm();
  readonly linksHelp = 'Um link por linha';
  readonly kind = computed(() => this.page().includes('game') ? 'game' : 'anime');
  readonly creating = computed(() => this.page().startsWith('create'));
  readonly current = computed(() => this.community.titles().filter(t => t.kind === this.kind()));
  readonly genres = computed(() => [...new Set(this.current().flatMap(t => t.genres))].sort());
  readonly studios = computed(() => [...new Set(this.current().map(t => t.studio).filter((s): s is string => !!s))].sort());
  readonly releaseYears = computed(() => [...new Set(this.current().map(t => t.year).filter((s): s is number => !!s))].sort((a,b) => b-a));
  readonly filtersCount = computed(() => [this.genre(), this.theme(), this.studio(), this.rank(), this.history(), this.animation(), this.soundtrack(), this.releaseYear()].filter(Boolean).length);
  readonly filtered = computed(() => this.current().filter(t => {
    return (!this.query() || fold(t.title).includes(fold(this.query()))) && (!this.genre() || t.genres.includes(this.genre())) && (!this.studio() || t.studio === this.studio())
      && (!this.theme() || (this.theme() === 'unknown' ? !t.themeResearch : t.themeResearch?.status === this.theme()))
      && (!this.rank() || t.rank !== null && t.rank >= Number(this.rank()))
      && (!this.history() || t.history !== null && t.history >= Number(this.history()))
      && (!this.animation() || t.animation !== null && t.animation >= Number(this.animation()))
      && (!this.soundtrack() || t.soundtrack !== null && t.soundtrack >= Number(this.soundtrack()))
      && (!this.releaseYear() || t.year === Number(this.releaseYear()));
  }).sort((a,b) => this.order() === 'rank' ? (b.rank ?? -1) - (a.rank ?? -1) || a.title.localeCompare(b.title) : (this.order() === 'za' ? -1 : 1) * a.title.localeCompare(b.title, 'pt-BR')));
  readonly groups = computed(() => {
    if (this.order() === 'rank') return [{ letter: 'Ranking AniWiki', titles: this.filtered() }];
    const map = new Map<string, LibraryTitle[]>();
    for (const t of this.filtered()) { const letter = /^[a-z]/i.test(fold(t.title)) ? fold(t.title)[0].toUpperCase() : '#'; map.set(letter, [...(map.get(letter) || []), t]); }
    return [...map].map(([letter, titles]) => ({ letter, titles }));
  });
  readonly categories = ['anime', 'game'] as const;
  constructor() {
    this.route.data.pipe(takeUntilDestroyed()).subscribe(d => { this.page.set(d['page'] || 'anime'); this.clearFilters(); });
    effect(() => {
      if (this.community.identityOpen()) requestAnimationFrame(() => document.getElementById('participant-name')?.focus());
    });
  }
  emptyForm() { return { title: '', year: '', cover: '', genres: '', themes: '', studio: '', writer: '', classification: '', synopsis: '', rank: '', history: '', animation: '', soundtrack: '', seasons: '', episodes: '', audio: '', language: '', subtitle: '', googleApproval: '', platforms: '', releaseDates: '', updates: '', links: '' }; }
  clearFilters() { this.query.set(''); this.genre.set(''); this.theme.set(''); this.studio.set(''); this.rank.set(''); this.history.set(''); this.animation.set(''); this.soundtrack.set(''); this.releaseYear.set(''); }
  votes(titleId: string) { return this.community.state().votes.filter(v => v.titleId === titleId && v.year === this.electionYear()); }
  voted(titleId: string) { return this.votes(titleId).some(v => v.personId === this.community.person()?.id); }
  voters(titleId: string) { return this.votes(titleId).map(v => this.community.name(v.personId)).join(', '); }
  comments(titleId: string) { return this.community.state().comments.filter(c => c.titleId === titleId); }
  leaders(kind: string) {
    const ranked = this.community.titles().filter(t => t.kind === kind).map(title => ({ title, votes: this.votes(title.id).length })).filter(t => t.votes > 0).sort((a,b) => b.votes-a.votes || a.title.title.localeCompare(b.title.title));
    return ranked.filter(t => t.votes === ranked[0]?.votes);
  }
  standings(kind: string) { return this.community.titles().filter(t => t.kind === kind).map(title => ({ title, votes: this.votes(title.id).length })).filter(t => t.votes).sort((a,b) => b.votes-a.votes || a.title.title.localeCompare(b.title.title)); }
  async vote(title: LibraryTitle) { await this.community.submit('/api/votes', { titleId: title.id, year: this.electionYear() }); }
  reactions(titleId: string, type: 'heart' | 'crown') { return this.community.state().reactions.filter(r => r.titleId === titleId && r.type === type && r.active); }
  reacted(titleId: string, type: 'heart' | 'crown') { return this.reactions(titleId, type).some(r => r.personId === this.community.person()?.id); }
  reactionTip(titleId: string, type: 'heart' | 'crown') {
    const people = this.reactions(titleId, type).map(r => this.community.name(r.personId));
    const unit = type === 'heart' ? (people.length === 1 ? 'coração' : 'corações') : (people.length === 1 ? 'coroa' : 'coroas');
    return `${type === 'heart' ? 'Gostei' : 'Gostei muito'} · ${people.length} ${unit}${people.length ? ' — ' + people.join(', ') : ' — ninguém reagiu ainda'}`;
  }
  async react(title: LibraryTitle, type: 'heart' | 'crown') { await this.community.submit('/api/reactions', { titleId: title.id, type, active: !this.reacted(title.id, type) }); }
  ratings(titleId: string) { return this.community.state().ratings.filter(r => r.titleId === titleId); }
  myRating(titleId: string) { return this.ratings(titleId).find(r => r.personId === this.community.person()?.id)?.score ?? 0; }
  average(titleId: string) { const ratings = this.ratings(titleId); return ratings.length ? (ratings.reduce((sum, r) => sum + r.score, 0) / ratings.length).toLocaleString('pt-BR', { maximumFractionDigits: 1, minimumFractionDigits: 1 }) : null; }
  ratingTip(titleId: string) { const ratings = this.ratings(titleId); return ratings.length ? ratings.map(r => `${this.community.name(r.personId)}: ${r.score}/5`).join(' · ') : 'Ninguém deu uma nota ainda.'; }
  async rate(title: LibraryTitle, score: number) { await this.community.submit('/api/ratings', { titleId: title.id, score }); }
  researchLabel(title: LibraryTitle) { return title.themeResearch?.status === 'isekai' ? 'Isekai' : title.themeResearch?.status === 'related' ? 'Caso de fronteira' : 'Fora do critério isekai'; }
  async comment(title: LibraryTitle) { if (await this.community.submit('/api/comments', { titleId: title.id, body: this.commentInput[title.id] || '' })) this.commentInput[title.id] = ''; }
  async save() {
    if (this.saving()) return;
    this.formError.set('');
    if (!this.form.title.trim()) { this.formError.set('Informe o título antes de cadastrar.'); return; }
    this.saving.set(true);
    const lines = (s: string) => s.split('\n').map(v => v.trim()).filter(Boolean);
    const ok = await this.community.submit('/api/titles', { ...this.form, kind: this.kind(), genres: this.form.genres.split(',').map(s => s.trim()).filter(Boolean), themes: this.form.themes.split(',').map(s => s.trim()).filter(Boolean), platforms: this.form.platforms.split(',').map(s => s.trim()).filter(Boolean), releaseDates: lines(this.form.releaseDates), updates: lines(this.form.updates), links: lines(this.form.links) });
    if (ok) Object.assign(this.form, this.emptyForm());
    this.saving.set(false);
  }
  host(url: string) { try { return new URL(url).hostname.replace(/^www\./, ''); } catch { return 'Acessar'; } }
  jump(letter: string) { document.getElementById('grupo-' + letter)?.scrollIntoView({ block: 'start' }); }
  trapFocus(event: KeyboardEvent) {
    if (event.key !== 'Tab') return;
    const nodes = [...document.querySelectorAll<HTMLElement>('.identity-card button:not(:disabled), .identity-card input')];
    const first = nodes[0]; const last = nodes[nodes.length - 1];
    if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus(); }
  }
  initials(title: string) { return title.split(' ').slice(0,2).map(w => w[0]).join('').toUpperCase(); }
}

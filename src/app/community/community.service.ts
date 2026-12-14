import { Injectable, signal, computed } from '@angular/core';
import type { CatalogAnime } from '../domain/models';

export interface Person { id: string; name: string; }
export interface LibraryTitle {
  themes?: string[];
  themeResearch?: ThemeResearch;
  id: string; kind: 'anime' | 'game'; title: string; year: number | null; cover: string | null;
  genres: string[]; studio: string | null; writer: string | null; classification: string | null;
  synopsis: string | null; rank: number | null; history: number | null; animation: number | null; soundtrack: number | null;
  seasons: number | string | null; episodes: number | string | null; audio: string | null; language: string | null; subtitle: string | null;
  googleApproval: string | null; platforms: string[]; releaseDates: string[]; updates: string[]; links: string[];
  createdBy?: string; createdAt?: string; number?: number;
}
export interface ThemeResearch { id: string; status: 'isekai' | 'not-isekai' | 'related'; themes: string[]; subtype: string | null; note: string; sources: { title: string; url: string }[]; }
export interface CommunityState {
  version: number; people: Person[]; titles: LibraryTitle[];
  votes: { personId: string; kind: string; titleId: string; year: number }[];
  comments: { id: string; titleId: string; personId: string; body: string; createdAt: string }[];
  reactions: { personId: string; titleId: string; type: 'heart' | 'crown'; active: boolean }[];
  ratings: { personId: string; titleId: string; score: number }[];
}
const empty = (): CommunityState => ({ version: 1, people: [], titles: [], votes: [], comments: [], reactions: [], ratings: [] });

@Injectable({ providedIn: 'root' })
export class CommunityService {
  readonly state = signal<CommunityState>(empty());
  readonly person = signal<Person | null>(null);
  readonly connected = signal(false);
  readonly ready = signal(false);
  readonly identityOpen = signal(false);
  readonly busy = signal(false);
  readonly notice = signal('');
  readonly failure = signal('');
  readonly originals = signal<LibraryTitle[]>([]);
  readonly research = signal<ThemeResearch[]>([]);
  readonly titles = computed(() => [...this.originals(), ...this.state().titles]);
  private apiBase = '';
  private token = '';
  private noticeTimer?: number;
  private readonly initialized: Promise<void>;
  constructor() {
    this.initialized = this.initialize();
    window.setInterval(() => { if (document.visibilityState === 'visible' && this.ready()) void this.refresh(); }, 20000);
  }

  async initialize() {
    try {
      const connection = await fetch(new URL('data/connection.json', document.baseURI));
      if (connection.ok) this.apiBase = String((await connection.json()).apiBase || '').replace(/\/$/, '');
      const catalog = await fetch(new URL('data/catalog.json', document.baseURI));
      if (!catalog.ok) throw new Error('Catálogo indisponível.');
      const data = await catalog.json();
      try {
        const research = await fetch(new URL('data/theme-research.json', document.baseURI));
        if (research.ok) this.research.set((await research.json()).entries);
      } catch { /* O catálogo continua disponível se a pesquisa não carregar. */ }
      this.originals.set(data.animes.map((a: CatalogAnime): LibraryTitle => ({
        id: a.id, kind: 'anime', title: a.title, year: a.year, cover: a.cover,
        themes: this.research().find(r => r.id === a.id)?.themes ?? [],
        themeResearch: this.research().find(r => r.id === a.id),
        genres: a.genres, studio: a.studio, writer: a.imported?.writer ?? null, classification: a.classification,
        synopsis: a.synopsis, rank: a.imported?.rank ?? null, history: a.imported?.history ?? null,
        animation: a.imported?.animation ?? null, soundtrack: a.imported?.soundtrack ?? null,
        seasons: a.imported?.reportedSeasons ?? a.seasons.length, episodes: a.imported?.reportedEpisodes ?? null,
        audio: a.imported?.audio ?? null, language: a.imported?.language ?? null, subtitle: a.imported?.subtitle ?? null,
        googleApproval: a.imported?.googleApproval ?? null, platforms: [],
        releaseDates: (a.imported?.releaseDates ?? []).map(r => `${r.season} · ${r.date} · ${r.episodes === 'N' ? 'Episódios não informados' : r.episodes + ' episódios'}`),
        updates: a.imported?.updates ?? [], links: a.links.map(l => l.url), number: a.imported?.number,
      })));
      await this.refresh();
      try { this.token = localStorage.getItem('aniwiki.identity') || ''; } catch {}
      if (this.token && this.connected()) {
        try { this.person.set(await this.request('/api/me')); }
        catch { this.token = ''; try { localStorage.removeItem('aniwiki.identity'); } catch {} }
      }
      if (!this.person() && this.connected()) this.identityOpen.set(true);
    } catch (error) { this.failure.set(error instanceof Error ? error.message : 'Não foi possível abrir a biblioteca.'); }
    finally { this.ready.set(true); }
  }
  async refresh() {
    try {
      const data = await this.request('/api/state');
      this.state.set({ ...empty(), ...data }); this.connected.set(true);
    } catch {
      this.connected.set(false);
      const response = await fetch(new URL('data/community.json', document.baseURI), { cache: 'no-store' });
      if (response.ok) this.state.set({ ...empty(), ...await response.json() });
    }
  }
  private async request(route: string, input?: unknown) {
    const response = await fetch(this.apiBase + route, { method: input === undefined ? 'GET' : 'POST', headers: { ...(input === undefined ? {} : { 'Content-Type': 'application/json' }), ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}) }, body: input === undefined ? undefined : JSON.stringify(input), cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const data = await response.json().catch(() => ({ message: 'Serviço de gravação indisponível.' }));
    if (!response.ok) throw new Error(data.message || 'Não foi possível concluir.');
    return data;
  }
  async register(name: string) {
    if (this.busy()) return;
    this.busy.set(true); this.failure.set('');
    try {
      const data = await this.request('/api/people', { name });
      this.token = data.token; this.person.set(data.person);
      try { localStorage.setItem('aniwiki.identity', data.token); } catch { this.notice.set('Nome reservado. Este navegador não permite lembrar o dispositivo.'); }
      this.identityOpen.set(false); await this.refresh();
    } catch (error) { this.failure.set((error as Error).message); }
    finally { this.busy.set(false); }
  }
  async submit(route: string, input: unknown): Promise<boolean> {
    if (this.busy()) return false;
    if (!this.person()) { this.identityOpen.set(true); return false; }
    this.busy.set(true); this.failure.set(''); this.notice.set('');
    window.clearTimeout(this.noticeTimer);
    try {
      await this.request(route, input);
      const personId = this.person()!.id;
      if (route === '/api/reactions') {
        const reaction = { ...input as { titleId: string; type: 'heart' | 'crown'; active: boolean }, personId };
        this.state.update(state => ({ ...state, reactions: [...state.reactions.filter(r => !(r.personId === personId && r.titleId === reaction.titleId && r.type === reaction.type)), reaction] }));
      } else if (route === '/api/ratings') {
        const rating = { ...input as { titleId: string; score: number }, personId };
        this.state.update(state => ({ ...state, ratings: [...state.ratings.filter(r => !(r.personId === personId && r.titleId === rating.titleId)), rating] }));
      } else if (route === '/api/votes') {
        const vote = { ...input as { titleId: string; year: number }, personId, kind: this.titles().find(t => t.id === (input as { titleId: string }).titleId)!.kind };
        this.state.update(state => ({ ...state, votes: [...state.votes.filter(v => !(v.personId === personId && v.kind === vote.kind && v.year === vote.year)), vote] }));
      } else {
        await this.refresh();
        this.notice.set('Salvo na biblioteca compartilhada.');
        this.noticeTimer = window.setTimeout(() => this.notice.set(''), 3500);
      }
      return true;
    }
    catch (error) { this.failure.set((error as Error).message); return false; }
    finally { this.busy.set(false); }
  }
  name(id: string) { return this.state().people.find(p => p.id === id)?.name || 'Participante'; }
  async retry() { await this.initialized; await this.refresh(); if (this.connected() && !this.person()) this.identityOpen.set(true); }
}

import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const normalized = value => String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').trim().toLowerCase().replace(/\s+/g, ' ');
export class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const fail = (message, status = 400) => { throw new HttpError(status, message); };
const text = (value, max = 200) => typeof value === 'string' ? value.trim().slice(0, max) : '';
const number = (value, max = 100000) => value === '' || value == null ? null : Number.isFinite(Number(value)) && Number(value) >= 0 && Number(value) <= max ? Number(value) : fail('Número fora do intervalo permitido.');
const url = value => { try { const u = new URL(value); if (['https:', 'http:'].includes(u.protocol)) return u.href; } catch {} return fail('Use links HTTP ou HTTPS válidos.'); };
export function tokenFor(id, secret) { return id + '.' + createHmac('sha256', secret).update(id).digest('base64url'); }
export function authenticate(token, state, secret) {
  const id = String(token ?? '').split('.')[0];
  const expected = Buffer.from(tokenFor(id, secret));
  const actual = Buffer.from(String(token ?? ''));
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) fail('Identificação do dispositivo inválida. Escolha seu nome para continuar.', 401);
  const person = state.people.find(p => p.id === id);
  if (!person) fail('Este nome não está mais registrado.', 401);
  return person;
}
export function register(state, input, secret) {
  const name = text(input.name, 40).normalize('NFKC');
  if (!/^[\p{L}\p{N}][\p{L}\p{N} ._-]{1,39}$/u.test(name)) fail('Use um nome de 2 a 40 caracteres, com letras ou números.');
  const key = normalized(name);
  if (state.people.some(p => p.key === key || normalized(p.name) === key)) fail('Esse nome já pertence a outra pessoa. Escolha outro.', 409);
  const person = { id: randomUUID(), name, key, createdAt: new Date().toISOString() };
  state.people.push(person);
  return { person, token: tokenFor(person.id, secret) };
}
export function createTitle(state, input, person, originals) {
  if (!['anime', 'game'].includes(input.kind)) fail('Tipo de título inválido.');
  const title = text(input.title);
  if (title.length < 2) fail('Informe o título.');
  const existing = [...originals.map(a => ({ ...a, kind: 'anime' })), ...state.titles];
  if (existing.some(a => a.kind === input.kind && normalized(a.title) === normalized(title))) fail('Esse título já está no catálogo. Não é possível cadastrá-lo novamente.', 409);
  const year = number(input.year, 2200);
  if (year !== null && (!Number.isInteger(year) || year < 1900)) fail('Informe um ano válido.');
  const list = (value, max = 20) => Array.isArray(value) ? value.slice(0, max).map(v => text(v)).filter(Boolean) : [];
  const links = list(input.links).map(url);
  const cover = text(input.cover, 1500);
  if (cover && !cover.startsWith('https://')) fail('A imagem deve usar HTTPS.');
  if (cover) url(cover);
  const record = {
    id: randomUUID(), kind: input.kind, title, year, cover: cover || null,
    genres: list(input.genres), themes: list(input.themes), studio: text(input.studio) || null, writer: text(input.writer) || null,
    classification: text(input.classification, 30) || null, synopsis: text(input.synopsis, 12000) || null,
    rank: number(input.rank, 11), history: number(input.history, 5), animation: number(input.animation, 5), soundtrack: number(input.soundtrack, 5),
    seasons: number(input.seasons), episodes: number(input.episodes), audio: text(input.audio) || null,
    language: text(input.language) || null, subtitle: text(input.subtitle) || null,
    googleApproval: text(input.googleApproval, 100) || null, platforms: list(input.platforms),
    releaseDates: list(input.releaseDates), updates: list(input.updates), links,
    createdBy: person.id, createdAt: new Date().toISOString(),
  };
  state.titles.push(record);
  return record;
}
export function vote(state, input, person, originals) {
  const year = Number(input.year);
  if (!Number.isInteger(year) || year < 1900 || year > new Date().getUTCFullYear() + 1) fail('Ano da eleição inválido.');
  const title = state.titles.find(t => t.id === input.titleId) ?? originals.find(t => t.id === input.titleId);
  if (!title) fail('Título não encontrado.', 404);
  const kind = title.kind ?? 'anime';
  const prior = state.votes.find(v => v.personId === person.id && v.kind === kind && v.year === year);
  if (prior) { prior.titleId = title.id; prior.createdAt = new Date().toISOString(); }
  else state.votes.push({ personId: person.id, kind, titleId: title.id, year, createdAt: new Date().toISOString() });
  return { ok: true };
}
export function comment(state, input, person, originals) {
  const title = state.titles.find(t => t.id === input.titleId) ?? originals.find(t => t.id === input.titleId);
  if (!title) fail('Título não encontrado.', 404);
  const body = text(input.body, 2000);
  if (body.length < 2) fail('Escreva um comentário de pelo menos 2 caracteres.');
  const entry = { id: randomUUID(), titleId: title.id, personId: person.id, body, createdAt: new Date().toISOString() };
  state.comments.push(entry);
  return entry;
}

function requireTitle(state, id, originals) {
  if (!state.titles.some(t => t.id === id) && !originals.some(t => t.id === id)) fail('Título não encontrado.', 404);
}

export function react(state, input, person, originals) {
  requireTitle(state, input.titleId, originals);
  if (!['heart', 'crown'].includes(input.type) || typeof input.active !== 'boolean') fail('Reação inválida.');
  state.reactions ??= [];
  const prior = state.reactions.find(r => r.personId === person.id && r.titleId === input.titleId && r.type === input.type);
  if (prior) { prior.active = input.active; prior.updatedAt = new Date().toISOString(); }
  else state.reactions.push({ personId: person.id, titleId: input.titleId, type: input.type, active: input.active, updatedAt: new Date().toISOString() });
  return { ok: true };
}

export function rate(state, input, person, originals) {
  requireTitle(state, input.titleId, originals);
  if (typeof input.score !== 'number' || !Number.isInteger(input.score) || input.score < 1 || input.score > 5) fail('Escolha uma nota inteira de 1 a 5.');
  state.ratings ??= [];
  const prior = state.ratings.find(r => r.personId === person.id && r.titleId === input.titleId);
  if (prior) { prior.score = input.score; prior.updatedAt = new Date().toISOString(); }
  else state.ratings.push({ personId: person.id, titleId: input.titleId, score: input.score, updatedAt: new Date().toISOString() });
  return { ok: true };
}

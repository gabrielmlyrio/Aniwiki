import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { JsonStore, emptyState } from './store.mjs';
import { register, authenticate, tokenFor, createTitle, vote, comment, react, rate } from './domain.mjs';

const secret = 'test-secret-with-at-least-thirty-two-characters';
const originals = [{ id: 'original-anime', title: 'Fullmetal Alchemist' }];
test('reserva global ignora espaços, caixa e acentos; identidade pública não dá acesso ao nome', () => {
  const state = emptyState();
  const first = register(state, { name: 'Gábriel' }, secret);
  assert.throws(() => register(state, { name: '  GABRIEL ' }, secret), /já pertence/);
  assert.equal(authenticate(first.token, state, secret).name, 'Gábriel');
  assert.throws(() => authenticate(first.person.id, state, secret), /inválida/);
  assert.throws(() => authenticate(tokenFor(first.person.id, 'wrong-secret'), state, secret), /inválida/);
});
test('cadastro só adiciona, preserva rank 11 e bloqueia título duplicado e links inseguros', () => {
  const state = emptyState(); const { person } = register(state, { name: 'Tiago' }, secret);
  assert.throws(() => createTitle(state, { kind: 'anime', title: 'fullmetal alchemist' }, person, originals), /já está/);
  assert.throws(() => createTitle(state, { kind: 'game', title: 'Teste', links: ['javascript:alert(1)'] }, person, originals), /HTTP/);
  assert.throws(() => createTitle(state, { kind: 'game', title: 'Teste', rank: 12 }, person, originals), /intervalo/);
  const game = createTitle(state, { kind: 'game', title: 'Um jogo', rank: 11 }, person, originals);
  assert.equal(game.rank, 11); assert.equal(game.history, null); assert.equal(game.year, null);
  assert.throws(() => createTitle(state, { kind: 'game', title: ' UM JOGO ' }, person, originals), /já está/);
  assert.equal(state.titles.length, 1);
});
test('cada pessoa tem um voto por ano e categoria, repetição não soma e troca transfere', () => {
  const state = emptyState(); const { person } = register(state, { name: 'Gabriel' }, secret);
  const game = createTitle(state, { kind: 'game', title: 'Jogo um' }, person, originals);
  const game2 = createTitle(state, { kind: 'game', title: 'Jogo dois' }, person, originals);
  vote(state, { titleId: game.id, year: 2025 }, person, originals);
  vote(state, { titleId: game.id, year: 2025 }, person, originals);
  assert.equal(state.votes.length, 1);
  vote(state, { titleId: game2.id, year: 2025 }, person, originals);
  assert.equal(state.votes[0].titleId, game2.id);
  vote(state, { titleId: 'original-anime', year: 2025 }, person, originals);
  vote(state, { titleId: game.id, year: 2024 }, person, originals);
  assert.equal(state.votes.length, 3);
  assert.throws(() => vote(state, { titleId: 'missing', year: 2025 }, person, originals), /não encontrado/);
});
test('comentários são atribuídos pelo servidor e ficam no JSON', () => {
  const state = emptyState(); const { person } = register(state, { name: 'Tiago' }, secret);
  const entry = comment(state, { titleId: 'original-anime', body: 'Gostei muito!', personId: 'forged' }, person, originals);
  assert.equal(entry.personId, person.id); assert.equal(state.comments.length, 1);
  assert.throws(() => comment(state, { titleId: 'missing', body: 'Olá' }, person, originals), /não encontrado/);
});
test('gravações concorrentes reservam um nome uma única vez e sobrevivem à reabertura', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aniwiki-json-')); const file = path.join(dir, 'community.json');
  const store = new JsonStore(file);
  const results = await Promise.allSettled(Array.from({ length: 8 }, () => store.mutate(state => register(state, { name: 'Gabriel' }, secret))));
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  const reopened = new JsonStore(file);
  assert.equal((await reopened.read()).data.people.length, 1);
  assert.equal(JSON.parse(await readFile(file, 'utf8')).people[0].name, 'Gabriel');
});
test('GitHub repete CAS em conflito e revalida unicidade no JSON mais recente', async () => {
  const originalFetch = globalThis.fetch;
  let gets = 0; let puts = 0;
  globalThis.fetch = async (_url, opts) => {
    if (opts.method === 'PUT') { puts++; return { status: 409, ok: false }; }
    gets++;
    const state = emptyState(); if (gets > 1) register(state, { name: 'Gabriel' }, secret);
    return { ok: true, json: async () => ({ sha: 'sha-' + gets, content: Buffer.from(JSON.stringify(state)).toString('base64') }) };
  };
  try {
    const store = new JsonStore('unused', { repository: 'owner/repo', branch: 'main', token: 'test' });
    await assert.rejects(store.mutate(state => register(state, { name: 'Gabriel' }, secret)), /já pertence/);
    assert.equal(gets, 2); assert.equal(puts, 1);
  } finally { globalThis.fetch = originalFetch; }
});

test('reações independentes por título, sem duplicação; desligar coração não remove coroa', () => {
  const state = emptyState(); const { person } = register(state, { name: 'Gabriel' }, secret);
  const input = { titleId: 'original-anime', type: 'heart', active: true, personId: 'forged' };
  react(state, input, person, originals); react(state, input, person, originals);
  assert.equal(state.reactions.length, 1); assert.equal(state.reactions[0].personId, person.id);
  react(state, { ...input, type: 'crown' }, person, originals);
  react(state, { ...input, active: false }, person, originals);
  assert.equal(state.reactions.filter(r => r.active).length, 1);
  assert.equal(state.reactions.find(r => r.type === 'crown').active, true);
  assert.throws(() => react(state, { ...input, type: 'fake' }, person, originals), /inválida/);
  assert.throws(() => react(state, { ...input, active: 'true' }, person, originals), /inválida/);
});

test('nota é inteira de 1 a 5, uma por pessoa/título, independente da eleição e do rank', () => {
  const state = emptyState(); const { person } = register(state, { name: 'Tiago' }, secret);
  for (const score of [0, 6, 2.5, '5', null]) assert.throws(() => rate(state, { titleId: 'original-anime', score }, person, originals), /1 a 5/);
  rate(state, { titleId: 'original-anime', score: 5 }, person, originals);
  rate(state, { titleId: 'original-anime', score: 3 }, person, originals);
  assert.equal(state.ratings.length, 1); assert.equal(state.ratings[0].score, 3);
  assert.equal(state.votes.length, 0);
  assert.throws(() => rate(state, { titleId: 'missing', score: 5 }, person, originals), /não encontrado/);
});

test('JSON antigo mantém nomes, votos e comentários ao receber notas e reações', async () => {
  const dir = await mkdtemp(path.join(tmpdir(), 'aniwiki-migration-')); const file = path.join(dir, 'state.json');
  const { writeFile } = await import('node:fs/promises');
  const legacy = { version: 1, people: [{ id: 'person-1', name: 'Lyrio' }], titles: [], votes: [{ personId: 'person-1', titleId: 'original-anime', year: 2025, kind: 'anime' }], comments: [{ id: 'comment-1', body: 'Já existia' }] };
  await writeFile(file, JSON.stringify(legacy));
  const store = new JsonStore(file);
  await store.mutate(state => rate(state, { titleId: 'original-anime', score: 5 }, legacy.people[0], originals));
  const saved = (await store.read()).data;
  assert.deepEqual(saved.people, legacy.people); assert.deepEqual(saved.votes, legacy.votes); assert.deepEqual(saved.comments, legacy.comments);
  assert.equal(saved.ratings.length, 1); assert.deepEqual(saved.reactions, []);
});

test('pesquisa cobre as 77 obras e separa fantasia, VR e reencarnação entre mundos', async () => {
  const { entries } = JSON.parse(await readFile('public/data/theme-research.json', 'utf8'));
  assert.equal(entries.length, 77); assert.equal(new Set(entries.map(e => e.id)).size, 77);
  assert.equal(entries.filter(e => e.status === 'isekai').length, 20);
  assert.equal(entries.filter(e => e.status === 'related').length, 2);
  assert.ok(entries.every(e => e.sources.length && e.note));
  assert.equal(entries.find(e => e.id === 'saihate-no-paladins-49').status, 'isekai');
  assert.equal(entries.find(e => e.id === 'maou-gakuin-no-futekigousha-35').status, 'not-isekai');
  assert.equal(entries.find(e => e.id === 'sword-art-online-22').status, 'related');
  const { animes } = JSON.parse(await readFile('public/data/catalog.json', 'utf8'));
  assert.ok(animes.find(a => a.id === 'kenja-no-mago-50').genres.includes('Seinen'));
  assert.ok(animes.find(a => a.id === 'arifureta-shokugyou-de-sekai-saikyou-51').genres.includes('Isekai'));
});

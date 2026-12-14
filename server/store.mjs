import { readFile, writeFile, mkdir, rename } from 'node:fs/promises';
import path from 'node:path';

export const emptyState = () => ({ version: 1, people: [], titles: [], votes: [], comments: [], reactions: [], ratings: [] });
const compatibleState = data => ({ ...emptyState(), ...data });
export class JsonStore {
  constructor(file, github = null) { this.file = file; this.github = github; this.queue = Promise.resolve(); }
  async read() {
    if (this.github) {
      const { repository, branch, token } = this.github;
      const response = await fetch(`https://api.github.com/repos/${repository}/contents/public/data/community.json?ref=${encodeURIComponent(branch)}`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json' } });
      if (!response.ok) throw new Error('Não foi possível ler o JSON do GitHub.');
      const file = await response.json();
      return { data: compatibleState(JSON.parse(Buffer.from(file.content, 'base64').toString('utf8'))), sha: file.sha };
    }
    try { return { data: compatibleState(JSON.parse(await readFile(this.file, 'utf8'))) }; }
    catch (error) { if (error.code === 'ENOENT') return { data: emptyState() }; throw error; }
  }
  mutate(change) {
    const operation = this.queue.then(async () => {
      for (let attempt = 0; attempt < 5; attempt++) {
        const { data, sha } = await this.read();
        const result = change(data);
        const content = JSON.stringify(data, null, 2) + '\n';
        if (this.github) {
          const { repository, branch, token } = this.github;
          const response = await fetch(`https://api.github.com/repos/${repository}/contents/public/data/community.json`, { method: 'PUT', headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' }, body: JSON.stringify({ message: 'AniWiki: atualizar biblioteca e comunidade', content: Buffer.from(content).toString('base64'), sha, branch }) });
          if (response.status === 409 || response.status === 422) continue;
          if (!response.ok) throw new Error('O GitHub não confirmou a gravação.');
        } else {
          await mkdir(path.dirname(this.file), { recursive: true });
          const temp = this.file + '.tmp';
          await writeFile(temp, content);
          await rename(temp, this.file);
        }
        return result;
      }
      throw new Error('Muitas gravações simultâneas. Tente novamente.');
    });
    this.queue = operation.catch(() => {});
    return operation;
  }
}

import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import Ajv from 'ajv';
import { parseLibrary } from '../src/app/domain/validate';
import { compareTitle, letterOf } from '../src/app/domain/text';

function arg(name: string): string | undefined {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : undefined;
}

export async function buildCatalog(dataDir: string): Promise<{ animes: unknown[]; errors: string[] }> {
  const names = await readdir(dataDir, { recursive: true });
  const files = names
    .filter((name): name is string => typeof name === 'string' && name.endsWith('.json'))
    .map(name => path.join(dataDir, name))
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));

  const schemaPath = path.resolve('schemas/anime.schema.json');
  const schema = JSON.parse(await readFile(schemaPath, 'utf8')) as object;
  const ajv = new Ajv({ allErrors: true, strict: false, allowUnionTypes: true });
  const validate = ajv.compile(schema);
  const entries: { path: string; value: unknown }[] = [];
  const errors: string[] = [];

  for (const file of files) {
    let value: unknown;
    try {
      value = JSON.parse(await readFile(file, 'utf8')) as unknown;
    } catch {
      errors.push(`${file}: JSON inválido`);
      continue;
    }
    if (!validate(value)) {
      for (const issue of validate.errors ?? []) {
        errors.push(`${file}: ${issue.instancePath || '/'} ${issue.message ?? 'inválido'}`);
      }
    }
    entries.push({ path: file, value });
  }

  const parsed = parseLibrary(entries);
  errors.push(...parsed.errors);
  const animes = [...parsed.animes].sort((a, b) => letterOf(a.title).localeCompare(letterOf(b.title), 'pt-BR') || compareTitle(a, b));
  return { animes, errors };
}

async function main() {
  const dataDir = path.resolve(arg('--data') ?? path.join('public', 'data', 'animes'));
  const outFile = path.resolve(arg('--out') ?? path.join('public', 'data', 'catalog.json'));
  const result = await buildCatalog(dataDir);
  if (result.errors.length > 0) {
    console.error(result.errors.join('\n'));
    process.exitCode = 1;
    return;
  }
  await mkdir(path.dirname(outFile), { recursive: true });
  await writeFile(outFile, `${JSON.stringify({ generated: true, animes: result.animes }, null, 2)}\n`);
  console.log(`Catálogo gerado com ${result.animes.length} animes em ${outFile}`);
}

function invokedDirectly(): boolean {
  const entry = process.argv[1];
  if (!entry) {
    return false;
  }
  return import.meta.url === pathToFileURL(path.resolve(entry)).href;
}

if (invokedDirectly()) {
  main().catch(error => {
    console.error(error);
    process.exitCode = 1;
  });
}

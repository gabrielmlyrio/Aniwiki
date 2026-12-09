# AniWiki — Made by Lyrio

Biblioteca pessoal de animes. O aplicativo é estático: cada anime é um JSON, o índice é gerado no build e a interface não grava no disco.

## Como rodar

```bash
npm start
```

Abre em `http://127.0.0.1:4200`. O comando gera `public/data/catalog.json` antes de subir a tela.

```bash
npm test
npm run build
npm run test:e2e
```

`npm test` cobre filtros, agrupamento, links e a validação que bloqueia o build. `npm run test:e2e` percorre o catálogo no navegador.

## Como cadastrar um anime

1. Crie `public/data/animes/<letra>/<id>.json`. O id é estável, em kebab-case, e não muda quando o título muda.
2. Use `examples/anime.json` como contrato. Nota, capa ou link desconhecido ficam `null`. Não use `0` no lugar de “não sei”.
3. Links só com `http` ou `https`. A tela não inventa onde assistir.
4. Rode `npm start` de novo. O índice é gerado; não edite `catalog.json`.
5. O progresso oficial muda nesse arquivo, no commit. O rascunho do navegador só ajuda a montar o JSON na ficha.

Os 26 títulos atuais são fictícios e estão marcados como exemplo. Apague esses JSON quando for colocar a biblioteca real.

## Decisões

- Angular, TypeScript e SCSS, como a especificação propõe. Não havia projeto anterior.
- Sem backend, banco, login ou publicação.
- A nota geral guarda fonte e data quando existirem. Nenhuma fonte externa foi ligada.
- Ordenar por nome mantém o salto A–Z. As outras ordens usam a lista inteira e desligam o salto.
- Filmes, OVAs e especiais não entram na contagem de temporadas e episódios regulares.

A ordem de leitura da especificação continua em `docs/`.

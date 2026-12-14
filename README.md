# AniWiki — Made by Lyrio

Biblioteca compartilhada de animes e jogos, com nomes sem senha, comentários, votos e campeões anuais. Os dados são JSON versionáveis: os animes originais ficam em arquivos individuais e as contribuições em `public/data/community.json`. O serviço Node grava no disco local ou, quando configurado, por commits no GitHub.

## Como rodar

```bash
npm ci
npm run build
npm run serve
```

Abra `http://127.0.0.1:4300`. Para recarga automática, rode `npm run api` em um terminal e `npm start` em outro; o frontend abre na porta 4200. O build/start gera `public/data/catalog.json`.

```bash
npm test
npm run test:community
npm run build
npm run test:e2e
```

`npm test` cobre filtros, agrupamento, links e a validação que bloqueia o build. `npm run test:e2e` percorre o catálogo no navegador.

## Como cadastrar um anime

1. Crie `public/data/animes/<letra>/<id>.json`. O id é estável, em kebab-case, e não muda quando o título muda.
2. Use `examples/anime.json` como contrato. Nota, capa ou link desconhecido ficam `null`. Não use `0` no lugar de “não sei”.
3. Links só com `http` ou `https`. A tela não inventa onde assistir.
4. Rode `npm start` ou `npm run build` de novo. O índice é gerado; não edite `catalog.json`.
5. O progresso oficial muda nesse arquivo, no commit. O rascunho do navegador só ajuda a montar o JSON na ficha.

O catálogo contém 77 animes importados da versão local na porta 5000, com 77 imagens armazenadas no projeto. Os 26 exemplos anteriores estão arquivados em `examples/catalog-original` e são usados pelos testes.

A apresentação usa uma lista compacta com capa, informações e detalhes expansíveis. O bloco `imported` preserva o AniWiki Rank original (incluindo 11), avaliações por categoria, dados de produção, lançamentos, atualizações e totais cadastrados. O catálogo antigo continua acessível em `/legacy`; a biblioteca principal não utiliza progresso pessoal fictício.

Pelo site, use **Criar anime** ou **Criar jogo**. Títulos duplicados são bloqueados e os registros não podem ser editados/excluídos pela interface ou API. Comentários e votos também ficam no JSON compartilhado. Só a identificação do dispositivo é lembrada no navegador.

Avalie qualquer título com 1–5 estrelas e reaja com coração vermelho ou coroa dourada. As reações mostram contagens e nomes ao passar o mouse; a eleição de campeão anual é uma escolha separada. Temas como isekai são independentes dos gêneros: a [pesquisa dos 77 títulos](docs/09-pesquisa-isekai.md) guarda classificação, ressalvas e fontes sem alterar o cadastro original.

As regras, limites de nomes sem login, configuração do GitHub, hospedagem da API, Docker e publicação estão em [docs/08-comunidade-e-publicacao.md](docs/08-comunidade-e-publicacao.md). GitHub Pages sozinho oferece leitura; a gravação precisa do serviço com credenciais privadas. O workflow de Pages é manual e não foi executado.

## Decisões

- Angular, TypeScript e SCSS, como a especificação propõe. Não havia projeto anterior.
- Frontend Angular e serviço Node sem novas dependências, sem banco e sem login/senha. Nenhuma publicação foi executada.
- A nota geral guarda fonte e data quando existirem. Nenhuma fonte externa foi ligada.
- Ordenar por nome mantém o salto A–Z. As outras ordens usam a lista inteira e desligam o salto.
- Filmes, OVAs e especiais não entram na contagem de temporadas e episódios regulares.

A ordem de leitura da especificação continua em `docs/`.

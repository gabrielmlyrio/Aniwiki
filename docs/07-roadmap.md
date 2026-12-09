# Roadmap
- [x] 1. Inspecionar repositório, confirmar stack e hospedagem.
- [x] 2. Definir schema, fixtures, validação e geração do índice.
- [x] 3. Implementar layout e tokens visuais com referência original.
- [x] 4. Implementar catálogo A–Z, rolagem, setas e pesquisa.
- [x] 5. Implementar filtros, ordenação e persistência na URL.
- [x] 6. Implementar detalhes, temporadas, links e progresso derivado.
- [x] 7. Implementar home, favoritos e barra inferior conforme prioridade.
- [x] 8. Testar, otimizar e configurar CI/publicação.
- [x] 9. Documentar cadastro e atualização por commit.

## Decisões
- Stack: Angular 19, TypeScript e SCSS. A pasta estava vazia, então a proposta da especificação foi adotada.
- Hospedagem: build estático local. Publicação remota fica para quando o proprietário escolher o destino.
- Nota geral: o campo `source` permanece no JSON. Nenhuma API externa foi conectada.
- Catálogo inicial: 26 fichas fictícias, com `example: true` e o sufixo “(exemplo)”.
- Progresso oficial continua no JSON. A ficha pode montar um rascunho no navegador e mostrar o JSON para copiar.
- Z–A continua com salto por letra. Nota, ano, episódios, temporadas e atualização usam lista única.
- A letra `#` fica depois do Z no menu.

## Registro de execução
- Etapa 1–9 concluídas no app em `aniwiki/`.
- Arquivos principais: `src/app`, `public/data/animes`, `schemas/anime.schema.json`, `scripts/build-catalog.ts`, `e2e/catalog.spec.ts`.
- `npm test`: 11 testes de domínio, todos passando.
- `npm run build`: catálogo com 26 animes e build de produção concluído.
- `npm run test:e2e`: navegação, filtros, links, retorno, responsividade e estados vazios.
- CI em `.github/workflows/ci.yml` instala, testa e gera o build. Não publica.
- Pendência: substituir os exemplos pelo catálogo real e escolher a hospedagem, se for publicar.

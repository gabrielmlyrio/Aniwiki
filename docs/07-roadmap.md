# Roadmap

## Reações silenciosas e recarregamento — 13/12/2026
- Causa adicional do recarregamento: Angular em desenvolvimento observava a gravação de `public/data/community.json`. Desativados live reload e HMR no comando start; a página fica estável ao gravar dados.
- Coração, coroa, estrelas e escolha anual não exibem aviso de sucesso nem recarregam o estado inteiro: atualizam somente sua lista correspondente após confirmação da API. Falhas de gravação continuam sendo informadas.
- Verificação E2E de reação exige ausência de aviso e preservação de posição. Reiniciar o servidor Angular é necessário para aplicar as opções novas.

## Posição ao reagir — 13/12/2026
- O aviso verde entrava e saía do fluxo do catálogo em cada gravação, alterando a altura da página e a rolagem.
- Aviso convertido em notificação fixa no canto inferior, com fechamento automático após 3,5 segundos. Confirmações não recebem foco nem deslocam títulos.
- Arquivos: `src/hub.scss`, `src/app/community/community.service.ts`, `e2e/community.spec.ts`. Regressão verifica a posição do coração e o scroll após coração/coroa.

## Pesquisa isekai, reações e notas — 13/12/2026
- Revisadas as 77 obras por premissa, com fontes individuais e ressalvas: 20 isekai, 2 relacionados/de fronteira (Sword Art Online e Blood Lad), 55 fora do critério adotado. Fantasia nativa, viagens espaciais, arcos isolados em outras dimensões e reencarnação no mesmo mundo não bastam. InuYasha inclui a ressalva de portal temporal; Hagure Yuusha inclui retorno/isekai reverso.
- Pesquisa separada dos gêneros em `public/data/theme-research.json`; relatório completo em `docs/09-pesquisa-isekai.md`, reproduzível via `scripts/classify-themes.mjs`. Nenhum gênero, nome reservado ou voto anterior foi substituído.
- Filtro de tema isekai independente de gênero, justificativa e fontes nos detalhes; temas separados também no formulário de títulos novos. Novos cadastros não são considerados pesquisados automaticamente.
- Coração vermelho (“gostei”) e coroa dourada (“gostei muito”), inicialmente sem preenchimento, com contagens e tooltip de participantes no hover/foco. Reações independentes por pessoa/título, idempotentes e reversíveis.
- Notas individuais de 1–5 estrelas, uma por pessoa/título, com média/quantidade de avaliadores; alterar uma nota não cria voto duplicado. Rank original 1–11 preservado, sem coração decorativo no cabeçalho. Escolha de campeão anual preservada como ação textual separada.
- JSON compartilhado compatível com registros antigos: novas listas `reactions`/`ratings` são preenchidas ao gravar, preservando pessoas, comentários e votos. Rotas novas validam título, autor e valores no servidor.
- Arquivos centrais: `server/domain.mjs`, `server/index.mjs`, `server/store.mjs`, `src/app/community`, `src/hub.scss`, pesquisa/relatório e testes.
- Validação final: build de produção, 11 testes de domínio, 10 testes de comunidade (incluindo migração de JSON antigo, notas, reações e cobertura da pesquisa) e 19 E2E no Chrome passaram: 40 testes. Os testes de escrita usam arquivo isolado; nenhuma reação ou nota fictícia foi inserida na biblioteca real. Filtros combinados, cores, tooltips, persistência após reload e mobile verificados. Serviço reiniciado com as novas rotas, preservando o segredo e os nomes cadastrados.

## Animes, jogos e comunidade — 13/12/2026
- Pedido do proprietário autoriza substituir o modo exclusivamente estático por gravação compartilhada em JSON. Nenhum banco ou dependência adicional foi introduzido.
- Criadas as áreas AniWiki Catálogo, AniWiki Jogos, Criar anime, Criar jogo e AniWiki Campeões. A apresentação anterior permanece em `/legacy` para compatibilidade e testes.
- Logo original recuperada da porta 5000. Banner composto em CSS com a logo; não havia um arquivo de banner separado disponível no projeto. Lista compacta com expansão, dados de produção, sinopse, avaliações e links preservados.
- Filtros de gênero/tipo, estúdio/desenvolvedora, rank 1–11, história, animação/visual, trilha sonora e ano. Catálogos de jogos inicialmente vazios, sem conteúdo inventado.
- Serviço Node com nomes globalmente únicos, identificação privada assinada por dispositivo, somente criação de títulos/comentários e votos por categoria/ano. Alterar o voto transfere a escolha; campeões mostram empates. Edição/exclusão por API recusadas.
- `public/data/community.json` é a fonte compartilhada de contribuições. Localmente a gravação é atômica em disco; o adaptador GitHub usa SHA, revalidação e repetição de conflitos. Nenhuma credencial foi incluída no frontend ou no repositório.
- API local na porta 4300 e Angular com proxy na porta 4200. Segredo local em `.local` ignorado pelo Git. Somente identificação e preferências ficam no navegador; cadastros, votos e comentários não usam cache local.
- Verificação final: build de produção passou; 11 testes de domínio, 6 de comunidade/persistência/conflitos e 18 E2E no Chrome passaram (35 testes). Testes de escrita isolados da biblioteca real; dois contextos de navegador verificam unicidade de nomes, cadastro duplicado, persistência após reload, comentários, votos e campeões compartilhados. Desktop/mobile revisados em capturas.
- Publicação preparada com Docker, variáveis de exemplo, workflow manual de Pages e `docs/08-comunidade-e-publicacao.md`. Não houve push, commit remoto, publicação nem uso de token GitHub. O adaptador remoto foi testado com respostas simuladas, sem escrever no repositório real.
- Pendências externas: escolher/hospedar a API e fornecer suas variáveis privadas para ativar gravação compartilhada online; configurar o endereço público em `connection.json`. GitHub Pages sozinho não grava. Nomes sem login identificam dispositivos, não pessoas reais; apagar o cache perde a identificação e o nome permanece reservado.

## Biblioteca real e apresentação em lista — 13/12/2026
- Importados os 77 registros de `http://127.0.0.1:5000/api/catalog` e 77 imagens locais. A aplicação na porta 5000 foi apenas consultada.
- Os exemplos foram arquivados em `examples/catalog-original`; os testes antigos interceptam o catálogo com essas fixtures.
- Lista expansível com capa à esquerda, metadados, AniWiki Rank original, nota dos fãs, sinopse, produção, avaliações, lançamentos, atualizações e links HTTP(S). Sidebar A–Z e filtros recolhíveis preservados.
- Notas sem votos permanecem nulas. Rank 11 preservado separado da escala 0–10. Dados de publicação no Discord e caminhos absolutos da máquina não foram incluídos. Contagem de comentários é uma fotografia da origem; não há importação de textos ou escrita remota.
- Datas, totais e atualizações mantidos conforme a origem, sem inferir correções; quantidades por temporada não informadas permanecem nulas. Status pessoal padrão “Quero ver” explicitado no README e nas notas do registro.
- Arquivos: `public/data/animes`, `public/assets/imported`, `examples/catalog-original`, componentes de catálogo e detalhes, domínio models/validate/text, estilos, README e testes E2E.
- Verificação: build com 77 animes e 11 testes de domínio passaram; 16 testes E2E no Chrome passaram, incluindo importação, links, imagens, expansão, 77 IDs únicos e mobile. Capturas desktop/mobile revisadas.
- Pendência: não há sincronização automática com a versão de origem nem importação de comentários individuais.

## Ajuste dos filtros — 13/12/2026
- Barra compacta com botão Filtros, total de resultados e ordenação. Painel inicialmente recolhido, categorias expansíveis e atalhos dentro de episódios/temporadas.
- Etiquetas dos filtros ativos com remoção individual e Limpar tudo; URL e combinação de filtros preservadas.
- Arquivos: `src/app/catalog/catalog.component.html`, `src/app/catalog/catalog.component.ts`, `src/styles.scss`, `e2e/catalog.spec.ts`.
- Validação: build de produção e 11 testes de domínio passaram. Os 14 testes E2E passaram usando o Chrome instalado com configuração temporária, pois o Chromium do Playwright não está instalado. Captura do painel revisada; fluxo mobile e remoção de etiquetas verificados.
- Pendência de ambiente: instalar o navegador padrão do Playwright para executar `npm run test:e2e` sem configuração local.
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

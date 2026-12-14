# Comunidade, JSON e publicação

## O que foi construído

- Catálogo de animes com os 77 títulos existentes, catálogo de jogos, formulário próprio para cada tipo e AniWiki Campeões.
- Títulos compactos expansíveis, logo original da versão da porta 5000, banner composto em CSS e filtros por gênero, estúdio/desenvolvedora, AniWiki Rank (1–11), história, animação/visual, trilha sonora e lançamento.
- Pessoas, novos títulos, votos e comentários são dados compartilhados em `public/data/community.json`. Os 77 animes originais continuam em `public/data/animes`.
- Não há login ou senha. O nome é reservado imediatamente na base compartilhada. Caixa, espaços e acentos são normalizados para impedir Gabriel/GABRIEL/Gábriel como registros diferentes.
- O navegador guarda somente uma credencial opaca de dispositivo em `aniwiki.identity`. A credencial é assinada com HMAC no servidor, não é publicada no JSON, não pode ser derivada do ID público e não armazena catálogo ou votos localmente.
- Cadastros só podem ser acrescentados. Títulos duplicados são recusados por tipo. Não existem rotas de edição ou exclusão: PUT, PATCH e DELETE são recusados. Correções administrativas continuam possíveis editando os JSON no código.
- Comentários novos são públicos, atribuídos pelo servidor à pessoa identificada e acrescentados ao JSON. Comentários da aplicação antiga não foram importados.

## Eleição

Um voto por pessoa, categoria (anime/jogo) e ano. Selecionar novamente o mesmo título não duplica o voto; selecionar outro transfere a escolha. Não existem eleições de história, trilha sonora ou outras categorias. Essas notas são somente filtros/metadados. A edição padrão é 2025. O ano da eleição é independente do ano de lançamento: a comunidade escolhe seus favoritos daquela edição entre os títulos cadastrados.

Campeões exibe os dois resultados lado a lado, participantes que votaram, ranking e todos os empatados na liderança. Sem votos, mostra um estado vazio. A eleição continua aberta e os resultados podem mudar. A página consulta os dados novamente a cada 20 segundos enquanto está visível.

## Reações e notas pessoais

O coração vermelho significa “gostei”; a coroa dourada significa “gostei muito”. Ambos começam com ícone de contorno, sem preenchimento, e podem ser ativados/desativados independentemente para qualquer título. Ao passar o mouse ou focar o botão com teclado, o tooltip mostra a contagem e os nomes que reagiram. Cada pessoa tem no máximo uma reação ativa de cada tipo por título. Repetir a mesma ação não duplica contagens.

As cinco estrelas representam nota pessoal inteira de 1 a 5. Uma pessoa pode avaliar todos os títulos; mudar a nota atualiza sua avaliação anterior. A média e o número de avaliadores são exibidos, e os nomes/notas ficam disponíveis no tooltip da média. Ausência de nota não é zero. O AniWiki Rank original, na escala 1–11, não é alterado pelas avaliações da comunidade e não usa coração decorativo no cabeçalho.

Reações ficam em `reactions` e notas em `ratings`, no mesmo `community.json`. JSON antigos sem esses campos são lidos com listas vazias; pessoas, votos e comentários existentes são preservados. As rotas são `POST /api/reactions` e `POST /api/ratings`, sempre identificando o autor pela credencial do dispositivo. A eleição anual usa exclusivamente `votes`, com a ação textual “Campeão [ano]”; reações e notas não mudam campeões automaticamente.

## Temas sem alterar gêneros

A pesquisa dos 77 animes está em `public/data/theme-research.json` e [09-pesquisa-isekai.md](09-pesquisa-isekai.md), com motivo e fontes por título. São 20 isekai pelo critério adotado, 2 casos relacionados (Sword Art Online e Blood Lad) e 55 fora do critério. A separação é editorial, com ressalvas explícitas para fantasia de portal e realidade virtual. Não basta ter magia ou reencarnação no próprio mundo para classificar como isekai.

Os gêneros originais não foram alterados. Os temas complementares são exibidos nos detalhes e há filtro de isekai independente do gênero. O script `npm run research:themes` reproduz o JSON e o relatório a partir da revisão em `scripts/classify-themes.mjs`, sem pesquisar automaticamente na internet e sem reescrever os registros originais. Para revisar uma classificação, atualize a revisão e suas fontes no código. Títulos novos permitem informar temas separados, mas não recebem status de pesquisa confirmada automaticamente.

## Rodar localmente

Node.js 22. Após `npm ci`:

```sh
npm run build
npm run serve
```

Abra `http://127.0.0.1:4300`. Esse processo serve o site e grava o JSON no disco, de verdade. Reiniciar o servidor mantém os dados. O segredo local é gerado em `.local/identity-secret` e deve ser preservado para os dispositivos continuarem reconhecidos.

Para desenvolvimento com recarga automática, rode `npm run api` e, em outro terminal, `npm start`. O Angular na porta 4200 encaminha `/api` à porta 4300.

## GitHub como fonte oficial

GitHub Pages hospeda arquivos estáticos e não executa o servidor de gravação. É necessário hospedar `server/index.mjs` em um serviço Node.js 22 ou container. O frontend pode ficar no GitHub Pages e a API nesse serviço, ou ambos podem ficar no mesmo servidor.

No servidor, configure as variáveis de `.env.example` pelo painel da hospedagem. O programa lê variáveis de ambiente do processo; o arquivo `.env.example` é apenas documentação, não é carregado automaticamente. Nunca publique os valores secretos.

- `GITHUB_TOKEN`: token refinado com permissão Contents: read/write somente para este repositório. Não precisa dar permissão de workflows. Guardar exclusivamente no servidor.
- `GITHUB_REPOSITORY`: `gabrielmlyrio/Aniwiki`.
- `GITHUB_BRANCH`: branch que guarda os dados, padrão `main`.
- `IDENTITY_SECRET`: segredo fixo com pelo menos 32 caracteres. Manter entre reinícios/instâncias; trocar invalida as identificações lembradas.
- `ALLOWED_ORIGINS`: origens exatas autorizadas, separadas por vírgula, por exemplo `https://gabrielmlyrio.github.io`. Origem não inclui `/Aniwiki/`.
- `HOST=0.0.0.0` e `PORT` fornecido pela hospedagem.

Com token e repositório configurados, cada ação relê `public/data/community.json` do GitHub, valida e atualiza o arquivo por commit usando o SHA anterior. Conflitos fazem reler e validar novamente antes de tentar gravar; assim duas pessoas não reservam o mesmo nome nem sobrescrevem votos uma da outra. O estado só é confirmado na interface depois da resposta de gravação. Sem essas variáveis, o modo local grava no disco, sem enviar nada ao GitHub.

Para frontend separado, altere somente `public/data/connection.json` para `{ "apiBase": "https://sua-api.example" }`. Esse endereço é público e não contém token. Com frontend e API no mesmo servidor, deixe `apiBase` vazio. Se a API não estiver conectada, a página abre os JSON como leitura e informa que não pode salvar; não simula cadastro local.

O catálogo estático é gerado por `npm run build`. Para publicar em um subdiretório do GitHub Pages, use `npm run build -- --base-href /Aniwiki/` e publique `dist/aniwiki/browser`. O workflow manual `pages.yml` prepara `404.html` para as rotas da aplicação. A conexão à API deve estar configurada no JSON antes do build. O backend pode usar uma branch exclusiva de dados, desde que o arquivo inicial exista nela. Os dados gravados na API aparecem imediatamente após consulta; um rebuild do frontend não é necessário para cada voto.

## Limites importantes

Sem uma conta ou verificação externa, o sistema reconhece dispositivos, não prova quem é uma pessoa real. Uma pessoa pode reservar outro nome em outro navegador; impedir isso exigiria autenticação, convite único ou aprovação manual. O desenho implementado impede reutilizar nomes existentes e forjar credenciais a partir do código/JSON público.

Se o usuário apagar os dados do navegador ou mudar de aparelho, o nome antigo continua reservado; não há recuperação automática sem autenticação. O dono pode administrar nomes e registros diretamente no JSON. Nomes, comentários e votos são públicos, como o repositório.

O GitHub possui limites de API e commits; a abordagem foi pensada para um grupo pequeno. CORS restringe navegadores autorizados, mas não transforma um formulário público em votação resistente a abuso. Não colocar tokens de GitHub, Discord ou segredos no frontend. O modo de arquivo local pressupõe uma única instância do processo; múltiplas instâncias devem usar o modo GitHub com controle por SHA.

## Validação

`npm test`, `npm run test:community`, `npm run build`, `npm run test:e2e`. Para usar o Chrome instalado em vez do Chromium do Playwright, configure `PLAYWRIGHT_CHANNEL=chrome`. Os testes de escrita usam `.local/e2e-community.json` e porta 4301, sem criar pessoas ou votos na biblioteca real.

Referências: https://docs.github.com/en/pages/getting-started-with-github-pages/creating-a-github-pages-site e https://docs.github.com/en/rest/repos/contents.

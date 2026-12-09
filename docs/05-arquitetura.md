# Arquitetura e dados
Proposta técnica: Angular, TypeScript, SCSS, JSON Schema, Playwright e hospedagem estática (GitHub Pages/GitHub Actions sugeridos, não obrigatórios). Não há backend nem banco. Confirmar stack caso já exista projeto.

Estrutura sugerida: public/data/animes/<letra>/<id>.json; public/data/catalog.json (gerado no build); public/data/settings.json; public/assets/covers, banners, platforms, branding. Separar componentes de layout, catálogo, filtros, detalhes, links e serviços de leitura/validação. IDs estáveis, independentes do nome. O índice deve ser derivado, nunca editado manualmente.

## Contrato de dados
Veja examples/anime.json. Campos obrigatórios: id, title, seasons, personal. Campos opcionais desconhecidos: null ou ausentes conforme schema. Nota geral contém score (0–10), source, updatedAt. Cada temporada tem ID/número único, tipo, totalEpisodes, watchedEpisodeNumbers, links e episodes. IDs de episódios únicos por temporada. Filmes/OVA/especiais separados de temporadas regulares; filtros padrão contam apenas temporadas regulares e seus episódios. Quantidade desconhecida não equivale a zero. Progresso e totais derivados dos dados, evitando duplicação.

Links: platform, url HTTP(S), language, dubbed, subtitled, quality, accessType, preferred. Validar referências, duplicatas, datas ISO, intervalos, imagens locais e progresso. URLs inválidas bloqueiam build; indisponibilidade remota pode gerar aviso, não inventar links. Imagens locais ou URLs autorizadas; fallback para imagem ausente.

CI: instalar dependências com lockfile, validar JSON, gerar catálogo, build, testes, publicar somente após sucesso. Não incluir credenciais ou dados privados em site público. Suportar base path da hospedagem e rotas de SPA. Documentar comandos reais após implementação.

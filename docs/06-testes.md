# Critérios de aceitação e testes
| ID | Cenário | Resultado esperado |
|---|---|---|
| T01 | Abrir catálogo | Sidebar A–Z fixa e scroll independente |
| T02 | Clicar Z ainda não renderizado | Salto correto sem recarregar |
| T03 | Rolar A até B | Destaque muda automaticamente |
| T04 | Letra sem resultados | Desabilitada e ignorada pelas setas |
| T05 | Combinar ano, episódios, temporadas e nota | Interseção correta, contadores atualizados |
| T06 | Mínimo maior que máximo | Validação impede intervalo inválido |
| T07 | Limpar filtros | Catálogo integral restaurado |
| T08 | Ordenar por nota | Lista global ordenada; navegação alfabética desativada |
| T09 | Voltar de detalhes | Filtros e posição restaurados |
| T10 | Carregar vários lotes | Sem duplicatas, capas lazy loading |
| T11 | Link de episódio presente | Abre link correto em nova aba |
| T12 | Link de episódio ausente | Fallback temporada/geral |
| T13 | Nenhum link | Estado indisponível |
| T14 | Abrir link | Progresso não muda sozinho |
| T15 | JSON com ID duplicado/progresso inválido | Build bloqueado |
| T16 | Nota desconhecida | Sem avaliação, não zero |
| T17 | Atualizar JSON e reconstruir | Catálogo reflete alteração |
| T18 | Teclado/mobile/QHD/4K | Controles acessíveis, sem sobreposição |
| T19 | Títulos acentuados/números | Agrupamento correto |
| T20 | Filmes e OVAs | Não distorcem contagem regular |

Implementar testes unitários de filtros, agregação, normalização e resolução de links; testes Playwright para navegação, filtros, retorno, responsividade e estados vazios. Usar fixtures fictícias. Registrar comandos, resultados e evidências. Testes ainda não executados: este pacote contém apenas especificações.

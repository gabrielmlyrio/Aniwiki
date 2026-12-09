# Navegação e filtros
Normalizar títulos para agrupamento (acentos equivalentes, caixa ignorada); números e símbolos em #. Ordenar com locale pt-BR e desempate por ID. Contadores refletem resultados filtrados. Letras vazias desabilitadas; setas pulam letras vazias. Sincronizar destaque com seção visível. Saltos diretos funcionam mesmo para seções ainda não renderizadas.

Infinite scrolling: renderizar em lotes, carregar capas sob demanda, virtualizar quando necessário; evitar duplicatas e preservar posição ao retornar dos detalhes. Ao mudar filtros, recalcular grupos e reiniciar posição de forma previsível. Exibir estado vazio e fim do catálogo.

| Filtro | Comportamento |
|---|---|
| Ano | mínimo/máximo inclusivos, ano inicial de lançamento |
| Episódios | mínimo/máximo inclusivos; atalhos 1–12, 13–24, 25–50, 51–100, 101+ |
| Temporadas | mínimo/máximo; exatamente 1, 2, 3, 4 ou 5+ |
| Avaliação geral | intervalo 0–10, passo 0,1 |
| Avaliação pessoal | intervalo independente 0–10 |
| Gêneros e tags | seleção múltipla |
| Status | pessoal e oficial separados |
| Plataforma/idioma | seleção múltipla |
| Estúdio/favoritos | filtros complementares |

Campos numéricos e sliders, máximo ilimitado representado por null, sem limites artificiais. Validar mínimo <= máximo. Filtros de categorias diferentes usam AND; valores da mesma categoria usam OR (proposta). Valores desconhecidos ficam fora de filtros numéricos ativos, mas aparecem sem filtro. Mostrar chips removíveis, limpar tudo, total de resultados e filtros na URL. Pesquisa ignora acentos e caixa. Salvar coleções no JSON, como Isekai nota >=7,5 e maratona até 12 episódios.

Ordenação: A–Z, Z–A, nota geral/pessoal, ano, episódios, temporadas, atualização e popularidade se disponível. Em ordenação não alfabética, usar lista global e desativar saltos por letra explicitamente; retornar ao modo A–Z restaura navegação. Empates por título e ID. Notas ausentes ao final.

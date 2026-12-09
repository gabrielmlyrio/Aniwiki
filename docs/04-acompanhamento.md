# Links e acompanhamento
Central de links deve ser prioritária e não exibir URLs longas como texto principal. Cards de plataforma com ícone, nome, temporada, idioma, legenda/dublagem, qualidade e tipo de acesso quando conhecidos, indicação preferencial e botão Assistir. Links cadastrados pelo proprietário; não inventar disponibilidade.

## Resolução de link
1. Identificar temporada e próximo episódio ainda não assistido.
2. Procurar link específico do episódio, priorizando plataforma preferida.
3. Se ausente, buscar link da temporada, depois link geral do anime.
4. Se não houver URL válida, mostrar indisponibilidade; nunca simular reprodução.
5. Abrir nova aba com noopener/noreferrer. Não marcar episódio como assistido automaticamente.

Status pessoais: planned, watching, completed, paused, dropped, waiting, rewatching. Registrar início, conclusão, progresso por temporada, nota, favoritos, comentários, motivo de abandono, reassistidas e atualização. Status oficial separado. Ao terminar temporada, sugerir próxima cadastrada; se não houver, informar conclusão ou espera conforme status oficial, sem alterar dados automaticamente.

Fluxo oficial: assistir → editar JSON → validar → commit → push autorizado → build/publicação. A interface estática lê os dados; opcionalmente pode oferecer copiar um trecho JSON atualizado, sem gravar no repositório. Preferências temporárias podem usar armazenamento local; progresso oficial não.

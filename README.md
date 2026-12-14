# WebHook Animes

Sistema web em Python (Flask) para montar posts de anime em Markdown, salvar no SQLite e enviar para webhook do Discord.

## Requisitos

- Python 3.10+
- pip

## Rodar local

```bash
pip install -r requirements.txt
python app.py
```

Depois abra:

- http://127.0.0.1:5000

## O que o sistema faz

- Campo no topo para salvar chave webhook.
- Duas abas: Criar Anime e Animes Salvos.
- Upload de imagem local (arquivo da maquina) para enviar no Discord como anexo.
- Cards expansivos com campos obrigatorios e dropdowns.
- Genero em dropdown amplo, classificacao em +12/+14/+16/+18/+21.
- Datas de lancamento por temporada com botao +.
- Atualizacoes com botao +.
- Links com campo unico e botao +.
- Persistencia em SQLite (animes.db) para reenviar depois.
- Envio individual e envio em lote para o Discord.

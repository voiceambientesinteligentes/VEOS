---
type: Guia
title: "Exportar o conhecimento das outras IAs"
description: "Comando para colar em cada IA e trazer o que ela sabe da VOICE."
tags: [ia, prompt]
---

# Comando para tirar o conhecimento das outras IAs (ChatGPT, Claude, Gemini etc.)

Como usar: abrir CADA IA, em CADA conta que o Fernando usou, e colar o comando abaixo (o bloco inteiro). Se a IA parar no meio, responder "continue". Salvar a resposta como arquivo `.md` com o nome `IA_<nome>_<conta>_<AAAA-MM-DD>.md` (ex.: `IA_chatgpt_pessoal_2026-12-25.md`). Se a IA gerar arquivos (orçamento em PDF, planilha, imagem de design), baixar também e mandar junto.

Anexos: a seção 12 do comando faz a IA listar todos os arquivos e dizer onde baixar cada um. Depois, baixar na mão (ChatGPT: conversa ou "Arquivos" do projeto; Claude: "Projetos > Arquivos" e os artefatos; Gemini: Drive) e guardar assim:

```
conhecimento-ias/
  IA_chatgpt_pessoal_2026-12-25.md
  IA_chatgpt_pessoal_anexos/
    orcamento_final.pdf
    planta_cliente1.png
  IA_claude_empresa_2026-12-25.md
  IA_claude_empresa_anexos/
```

Use o mesmo nome da tabela do `.md` em cada arquivo. Se um anexo tiver dado pessoal de cliente (CPF, telefone, endereço), cubra ou apague esses campos antes de enviar.

Formato recomendado para enviar ao Claude Code: **Markdown (.md)** para o texto, mais os **arquivos originais** dos documentos de exemplo (PDF, XLSX, DOCX, PNG) numa pasta ao lado. Não converter tudo para PDF: o Markdown mantém a estrutura sem perda e o PDF/imagem original só vale para mostrar o visual.

---

## COMANDO (copiar daqui)

Você vai fazer um inventário completo de tudo o que sabe sobre mim e sobre a minha empresa, a VOICE Ambientes Inteligentes (automação residencial de alto padrão, Wi-Fi, áudio e vídeo, segurança), a partir das nossas conversas, da sua memória, das instruções personalizadas, dos projetos e dos arquivos desta conta. O objetivo é passar esse conhecimento para outro sistema, então o que importa é ser FIEL e COMPLETO.

REGRAS
1. Não invente. Se não tem certeza, escreva "não sei" ou "inferido". Separe sempre: FATO (eu disse), PREFERÊNCIA (eu pedi assim), INFERÊNCIA (você deduziu).
2. Quando eu escrevi alguma coisa de um jeito específico, copie a minha frase original entre aspas, em vez de resumir.
3. Procure em todo o histórico que você consegue acessar (memória, conversas antigas, projetos, arquivos). Diga no começo o que você conseguiu e o que NÃO conseguiu acessar.
4. Privacidade: troque CPF, CNPJ, telefone, e-mail e endereço de clientes finais por [CLIENTE-1], [CLIENTE-2] etc. NUNCA escreva senhas, chaves, tokens ou códigos de acesso. Nomes de empresas parceiras e de escritórios de arquitetura podem ficar.
5. Responda em português, em Markdown, com os títulos numerados abaixo. Se for longo, divida em partes e termine cada parte com "FIM DA PARTE X. Digite continue". Não pule seções: se não houver nada, escreva "sem informação".

SEÇÕES

1. ACESSO: o que você consegue ver (quantas conversas, de que período, se tem memória, projetos, arquivos).

2. COMO EU PEÇO E COMO QUERO A RESPOSTA: tamanho, tom, idioma, formato (lista, tabela, texto corrido, passo a passo), o que eu odeio, o que eu sempre corrijo, palavras e expressões que eu uso, como eu costumo abrir uma pergunta. Cite 10 pedidos meus reais, copiados, que representem meu jeito de perguntar.

3. A VOICE: o que vendemos e o que NÃO vendemos, serviços, produtos, marcas, protocolos (cabeado, sem fio, Wi-Fi, Zigbee, Alexa, Home Assistant, etc.), método de trabalho em etapas, regras de produto, regras de preço, prazos, garantia, política com arquitetos (RT/comissão), cidades de atuação, diferenciais, concorrentes citados.

4. CLIENTES E PARCEIROS (sem dado pessoal): tipos de cliente, perfil do arquiteto/designer, escritórios e construtoras citados, projetos entregues, objeções que ouvimos e como respondemos.

5. PERGUNTAS E DÚVIDAS RECORRENTES: liste por tema as perguntas que eu fiz mais de uma vez, as dúvidas que eu tive e a resposta que você deu (resumo + o ponto-chave). Marque as que ficaram SEM resposta boa.

6. SEGMENTOS E ASSUNTOS: agrupe tudo que conversamos em temas (ex.: vendas, orçamento, instalação, Alexa, Instagram, e-mail, financeiro, jurídico, impostos, contratos, tecnologia, design). Para cada tema: o que decidimos, o que ficou pendente, regras que você deve seguir.

7. ESTILO DE DESIGN: cores (códigos hex), fontes, espaçamento, estilo de botões e cartões, tom visual, referências que eu mandei, o que eu aprovei e o que eu recusei. Cubra: site, Instagram, apresentação, orçamento, proposta, e-mail, painel do morador, aplicativos. Se existir código (HTML/CSS) ou prompt de design que você criou, cole inteiro.

8. DOCUMENTOS DE EXEMPLO: para cada tipo de documento que você criou para mim (orçamento, proposta, contrato, ordem de serviço, checklist, roteiro, e-mail, mensagem de WhatsApp, planilha, apresentação), entregue o MELHOR exemplo aprovado, COMPLETO e na íntegra, no formato em que foi feito (Markdown, HTML ou texto), mais: estrutura (seções, ordem, campos, tabelas), regras de cálculo, texto padrão que se repete, e o que eu pedi para mudar. Se não consegue colar o arquivo, gere um arquivo para baixar.

9. DECISÕES E REGRAS DE NEGÓCIO: tudo que eu decidi (política, preço, margem, impostos, prazos, quem faz o quê), com a data aproximada e a frase original quando existir. Destaque o que mudou de opinião ao longo do tempo (a versão mais nova vale).

10. PENDÊNCIAS E CONTRADIÇÕES: o que ficou em aberto, o que está contraditório entre conversas, e o que você precisaria perguntar para mim.

11. FERRAMENTAS E CONTAS: sistemas que eu uso ou citei (nomes e para que servem, sem senha).

12. ANEXOS: faça uma tabela com TODOS os arquivos que conseguir ver nesta conta: (a) que eu enviei (orçamentos, plantas, fotos, PDFs, planilhas, catálogos, prints de design) e (b) que você gerou para mim (documentos, imagens, planilhas, código). Colunas: nome do arquivo, tipo, data aproximada, o que é, em que conversa/projeto apareceu, se é a VERSÃO FINAL aprovada ou um rascunho, e se eu consigo baixar. Para cada arquivo de texto ou código que você gerou, cole o conteúdo inteiro numa seção "ANEXO <nome>". Para arquivo que você não consegue colar (PDF, imagem, planilha), diga exatamente onde eu baixo (ex.: "conversa X, botão de download" ou "Projeto Y > Arquivos"). Não descreva do que você lembra: se não vê o arquivo, escreva "não acessível".

13. RESUMO FINAL: as 20 coisas mais importantes que outro assistente precisa saber para me atender como você atende.

---

## O que o Claude Code faz com o arquivo recebido

1. Lê os `.md` e os originais (PDF: texto e visual; imagem: vejo direto; planilha: leio as fórmulas; DOCX: leio texto e estilos) de cada IA, conferindo contra a tabela de anexos.
2. Separa fato, preferência e inferência; descarta o que a versão mais nova contradiz.
3. Integra no VEOS: regras de negócio e estilo de resposta nos playbooks/manuais da IA; documentos de exemplo como modelos (orçamento, proposta, e-mail); design nos temas e nos modelos de documento; perguntas recorrentes como respostas prontas e testes.
4. Nada de senha, chave ou dado pessoal de cliente é gravado no repositório.

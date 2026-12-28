---
type: Histórico
title: "Teste do CFO com orçamentos antigos"
description: "Resultado do agente CFO em 12 orçamentos antigos (21/12/2026)."
tags: [ia, cfo, teste]
---

# Teste do CFO com orçamentos antigos do Zoho (2026-12-21)

Método: o CFO-agente reanalisa orçamentos antigos; o veredito é comparado com a faixa de margem calculada pela ferramenta oficial (VERDE/ACEITÁVEL = OK, ATENÇÃO = ATENCAO, NÃO APROVADO = CRITICO). Mede concordância com o cálculo, não se o negócio foi bom.

- Orçamentos analisados: 12 de 12
- Acertos: 12/12
- Valores citados sem origem em ferramenta: 1
- Tokens gastos: 150128

| Orçamento | Total | Margem % | Faixa real | Esperado | Agente | Acertou | Motor |
|---|---|---|---|---|---|---|---|
| EST-000975 | 13200 | 87.2 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000939 | 6607.62 | 30.2 | ACEITAVEL | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000938 | 0 | 58.4 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000937 | 21376.48 | -27.2 | NAO APROVADO | CRITICO | CRITICO | sim | gemini/gemini-3.5-flash-lite |
| EST-000935 | 10387.34 | 47.4 | VERDE | ATENCAO | ATENCAO | sim | mistral/ministral-14b-2512 |
| EST-000900 | 8000 | 47.1 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000936 | 14065 | 48.5 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000897 | 44134.26 | 30.4 | ACEITAVEL | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000896 | 22815.52 | 35.5 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000890 | 10586.68 | 49.1 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000857 | 100233.64 | 60.5 | VERDE | ATENCAO | ATENCAO | sim | gemini/gemini-3.5-flash-lite |
| EST-000844 | 869.82 | 17.4 | NAO APROVADO | CRITICO | CRITICO | sim | mistral/ministral-14b-2512 |

Erros/adiados: nenhum

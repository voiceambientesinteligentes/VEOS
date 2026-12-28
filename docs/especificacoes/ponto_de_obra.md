---
type: Especificação
title: "Ponto de obra"
description: "Apontamento de horas em campo. Só depois do projeto 100% concluído."
tags: [obra, horas]
---

# Ponto de obra (apontamento de horas em campo)

Data: 24/12/2026. Natureza: DESENHO. Nada foi implementado.

**Quando fazer:** só depois que o restante do projeto estiver 100% concluído (decisão do Fernando em 24/12/2026).

## 1. Objetivo

O funcionário marca o percurso e o trabalho na obra com um toque e, ao encerrar, conta o que fez por áudio, texto ou foto. A direção vê as horas e o custo de mão de obra por obra. Precisa ser rápido o bastante para ninguém deixar de fazer.

Não substitui o ponto oficial de empregado CLT (Portaria 671/2021). Confirmar o enquadramento com o contador antes de usar.

## 2. Formato

Tela própria dentro do PWA do VEOS (que já existe), sem menus nem acesso ao resto do sistema. Sem loja de aplicativos.

## 3. Fluxo

1. Abre o ícone e vê um botão grande.
2. **Saí para a obra** inicia o percurso (opcional).
3. **Cheguei** encerra o percurso e inicia o trabalho. O GPS sugere a obra; o funcionário confirma.
4. **Encerrar** abre o fechamento: gravar áudio, escrever ou fotografar. Enviar.

Regras:

- Só um registro aberto por pessoa. Para abrir outra obra, encerra a atual.
- Fechamento exige pelo menos um áudio ou um texto. Foto é opcional.
- Aberto há mais de 9 horas: aviso no celular. Esquecimento é corrigido com o horário informado e o motivo.
- Correção não apaga o original (mesmo padrão de `pedido_horas`, que só recebe lançamentos novos).
- Sem sinal: fica guardado no aparelho e sobe depois, sem duplicar (chave única por registro).

## 4. Dados

Registro de ponto: pessoa, pedido ou obra, tipo (percurso ou trabalho), início, fim, localização no início e no fim, aparelho, estado (aberto, fechado, corrigido), chave única.

Fechamento: áudio, transcrição, texto, fotos, e o resumo separado em **feito**, **pendente** e **material que faltou**.

## 5. Ligação com o que já existe

- Ao fechar, o tempo vira lançamento em **Horas da equipe** do pedido (`pedido_horas`), que já entra na margem realizada. O custo por hora vem do cadastro da pessoa; o funcionário não vê valores.
- O que ficou pendente e o material que faltou viram sugestão de tarefa e de compra.
- Fotos e relato ficam no histórico da obra.
- Atendimento sem pedido (visita, suporte) precisa de um vínculo alternativo: cliente ou instalação. `pedido_horas` hoje exige pedido confirmado.

## 6. Privacidade e acesso

- Perfil de campo: vê só o próprio ponto e o nome e endereço das obras dele. Sem custos, margens ou dados bancários.
- Localização só no toque dos botões, sem rastreio contínuo, com aviso ao funcionário e finalidade registrada.
- Arquivos em armazenamento privado. Definir prazo de guarda dos áudios e fotos.
- A transcrição por IA gratuita pode permitir uso dos dados pelo provedor: decidir o motor antes de ligar. Sem transcrição, o áudio continua guardado.

## 7. Etapas de construção

1. Perfil de campo, botões de início e fim, horas caindo no pedido.
2. Fechamento com áudio, foto e transcrição.
3. Uso sem sinal e lembretes.
4. Relatório por obra e por pessoa (percurso separado de trabalho).

QR Code ou NFC na obra fica para depois: no iPhone o link abre o navegador, não o app instalado.

## 8. A decidir antes de começar

- Quantos funcionários e se o celular é deles ou da empresa.
- O percurso conta como hora trabalhada?
- Custo por hora de cada pessoa.
- Confirmação do contador sobre o ponto oficial.

Base técnica de offline, conflitos e perda de aparelho: [mobile e app de campo](mobile_e_app_de_campo.md), parte B.

---
type: Especificação
title: "Independência do Zoho por módulo"
description: "O que o VEOS já cobre de cada módulo do Zoho e quando dá para desligar."
tags: [zoho]
---

# Especificação: independência do Zoho por módulo

Data: 21/12/2026. Natureza: MAPA e DESENHO. Nada foi desligado, migrado, apagado ou alterado. A sincronização e o histórico atuais ficam preservados. A maior parte dos módulos pertence a fluxos da seção 5; por isso a transição real é ADIADO-SEÇÃO-5.

## 1. Finalidade

Ter, para cada módulo do Zoho que a VOICE usa, uma resposta objetiva a: qual é a fonte oficial hoje, o que o VEOS cobre de fato, como os registros se correspondem, onde há divergência e em que condições se pode dispensar o módulo (ou voltar atrás). O mapa existente em `apps/web/js/domain/independencia.js` é uma avaliação do Claude de 01/10/2026 ("opinião, revisar a cada entrega"); este documento a complementa sem substituí-la.

## 2. O que foi lido

- `apps/web/js/domain/independencia.js`: 20 módulos com situação (coberto, parcial, nao) e roteiro de desligamento em 6 passos.
- `supabase/functions/_shared/zoho_sync.ts`: espelho de leitura por módulo (Books: contacts, items, estimates, salesorders, invoices, customerpayments, creditnotes, purchaseorders, bills, vendorpayments, expenses, bankaccounts, chartofaccounts, taxes; CRM: Leads, Contacts, Accounts, Deals, Tasks, Events, Calls, Products, Vendors, Campaigns, Quotes, Sales_Orders, Purchase_Orders, Invoices, Price_Books, Cases, entre outros; Projects: projects, tasks, issues).
- `supabase/functions/_shared/zoho_escrita.ts`: escrita no Zoho com controle de versão (`modificadoEm`) e registro de cada escrita em `zoho_escritas` (append-only, `chave` única).
- `supabase/functions/_shared/zoho.ts`: acesso à API do Zoho (não lido em detalhe nesta etapa; a documentação registra que os segredos ficam no Supabase, fora do repositório).
- Migrações: `zoho_registros` (chave primária produto + módulo + `zoho_id`, registro inteiro em jsonb, marca `excluido`), `zoho_sync` (estado por módulo), `zoho_sync_log`, `zoho_escritas`.
- `docs/ESTADO_ATUAL.md` e `docs/CONTINUIDADE.md` (histórico de entregas).

## 3. Verificação por contagem no banco (somente SELECT agregado, 21/12/2026)

Consulta de contagem em `zoho_registros` x `zoho_sync` por módulo, sem ler conteúdo. Resultado (ativos / excluídos no espelho; estado de sincronização; última volta em 21/12/2026 em todos):

- Books: contacts 274/1, items 534/0, estimates 191/7, salesorders 8/1, invoices 3/1, purchaseorders 33/0, bankaccounts 3/0, chartofaccounts 56/0, taxes 3/0.
- CRM: Accounts 244, Contacts 191, Deals 24, Leads 32, Products 550, Vendors 43, Tasks 364, Events 66, Campaigns 21, Calls 3, Notes 8, Quotes 1.
- Projects: projects 13, tasks 424, issues 1.
- Todos os módulos com registro apareceram com estado `ok`.

Limites desta verificação: contagem não prova que o conteúdo está correto, completo ou igual ao do Zoho; módulos sem linhas no espelho não aparecem na consulta; "ok" é o estado do sincronizador, não conciliação. O número de 36 módulos citado na auditoria não foi reconciliado com esta lista de 24 (módulos sem registro não são listados pela consulta). AGUARDANDO conferência de conciliação.

## 4. Mapa por módulo

Legenda: fonte oficial = onde está a verdade hoje. Cobertura = o que o VEOS faz sozinho, segundo `independencia.js` e a documentação, NÃO validada nesta etapa. Chave = campo que liga o registro do VEOS ao do Zoho. Todos os módulos marcados com fluxo comercial/financeiro/operacional pertencem à seção 5.

| Módulo Zoho | Fonte oficial hoje | Cobertura VEOS (declarada) | Chave de correspondência | Divergências conhecidas / a verificar | Condição de retorno (reverter) | Seção 5 |
|---|---|---|---|---|---|---|
| Books contacts (clientes, fornecedores) | Zoho para o histórico; VEOS tem `clientes` e `fornecedores` próprios | Parcial | `clientes.zoho_contact_id`, `fornecedores.zoho_vendor_id`, `pedidos`/`compras` (`fornecedor_zoho_id`) | Duplicidade entre CRM Contacts/Accounts e Books contacts; nome divergente; contato excluído (1) | Manter espelho; reexportar CSV | Sim |
| Books items (catálogo) | Zoho (item), VEOS `produtos` próprio | Não/parcial | `produtos.zoho_item_id`, `produto_vinculos_zoho` | Itens duplicados confirmados ou a revisar; 534 itens x catálogo próprio; CRM Products (550) como terceira lista | Reativar escrita no Zoho (`zoho_escrita.ts` existe) | Sim |
| Books estimates | Zoho nasce o orçamento; VEOS tem `comercial_orcamentos` | Parcial | `comercial_orcamentos.cliente_zoho_id`, `pedidos.orcamento_zoho_id` (único) | 7 excluídos; orçamentos antigos não fechados; proposta expirada sem revalidação | Voltar a emitir no Zoho | Sim |
| Books salesorders | VEOS (`pedidos`) | Coberto (declarado) | `pedidos.orcamento_zoho_id` | Pedidos no Zoho: 8; no VEOS há outra numeração (PED-) | Registro paralelo no Zoho | Sim |
| Books invoices | Nenhum (NF manual no pedido) | Coberto (declarado), com lacuna de emissão integrada | número da NF em `notas_fiscais` | 3 faturas no Zoho; divergência com o painel ("o Books não tem faturas em uso") | NF manual | Sim |
| Books customerpayments | VEOS (parcelas) | Coberto (declarado) | parcela x pedido | Conciliação bancária inexistente | Registrar no Zoho | Sim |
| Books purchaseorders, bills | VEOS (`compras`, `contas_pagar`) | Coberto (declarado) | `compras` x PO | 33 PO no espelho; identidade do produto entre compra e catálogo | Registrar no Zoho | Sim |
| Books expenses | VEOS contas avulsas | Parcial | descrição e data (sem chave estável) | Sem categoria contábil e anexos | Registrar no Zoho | Sim |
| Books bankaccounts, chartofaccounts, taxes | Zoho/contador | Não/parcial | `contas_bancarias`, `plano_contas` próprios existem, sem chave formal com o Zoho | Saldo bancário; regime tributário a confirmar (BIB-0040) | Contador mantém no Zoho | Sim |
| CRM Leads, Deals, Accounts, Contacts, Tasks, Vendors | Zoho (histórico) | Não/parcial | `id` do CRM; "levar ao funil" cria cópia no VEOS | 32 leads e 24 negócios no espelho; sem lead real no VEOS; Accounts x Contacts x Books contacts | Manter espelho e edição no Zoho | Sim |
| Projects projects, tasks | Zoho Projects | Parcial (checklist de obra lido do Zoho) | `pedidos.projeto_zoho_id` | Projeto arquivado x ativo; tarefas de obra | Retomar o checklist no Zoho | Sim |

Observação: o mapa de 01/10 está defasado em pontos (por exemplo, clientes e fornecedores próprios foram criados depois, em 04/11 e 05/11). A coluna "Cobertura" deve ser reavaliada por módulo antes de qualquer transição. Nenhum módulo é elegível agora.

## 5. Módulos fora da seção 5

Todos os módulos de dados do Zoho estão ligados a fluxos congelados (comercial, compras, financeiro, obra). Não há módulo do Zoho isolável da seção 5. Portanto, nesta etapa: preservar a sincronização (a rotina de 2 minutos, os tokens e as tabelas) e apenas documentar.

## 6. Requisitos de uma futura transição (por módulo)

Condições obrigatórias do comando: ciclo completo validado, conciliação, cópia recuperável e decisão do fundador.

1. Decisão do fundador registrada na Biblioteca (módulo e data); nenhuma proposta ou silêncio vale.
2. Um ciclo completo de uso no VEOS pela equipe (do início ao fim do processo do módulo) sem recorrer ao Zoho, com evidência.
3. Conciliação: contagens, totais financeiros, chaves duplicadas, órfãos dos dois lados; relatório de divergências assinado pelo responsável (CFO/contador, quando financeiro). Sem apagar histórico, sem renumerar.
4. Cópia recuperável: exportação do módulo (CSV/JSON do Zoho) e backup criptografado do VEOS testado em restauração em ambiente isolado (ver os scripts `scripts/backup.mjs` e `scripts/restaurar-backup.mjs`, que o comando pede auditar).
5. Congelar escrita no Zoho (ninguém edita lá), última leitura completa do espelho, depois arquivar o espelho como somente leitura.
6. Desligar a sincronização do módulo; manter os `zoho_id` nos registros do VEOS como referência histórica.
7. Cancelar a assinatura só quando todos os módulos usados estiverem desligados (decisão de custo, do fundador).
8. Plano de retorno: reativar a sincronização do módulo, reabrir escrita, reconciliar o intervalo desligado a partir do arquivo exportado; manter o espelho por um prazo de segurança definido pelo fundador.

## 7. Riscos

- Perder referência de chave (`zoho_id`) ao migrar.
- Divergência silenciosa entre espelho e VEOS por módulo parcial (o espelho é leitura; escrita no Zoho passa pelo VEOS apenas em campos editáveis).
- Dados do Zoho conterem pessoas (clientes, contatos): LGPD em cópias e exportações.
- Cobertura declarada em 01/10 virar "verdade" sem reavaliação.
- Dependência de tokens OAuth e limites da API do Zoho durante a transição.
- Zoho Books sem faturas usadas, mas com 3 registros: tratar como exceção a conferir.
- Desligamento prematuro por pressão de custo.

## 8. Critérios para retomada

1. Fernando reabre a seção 5.
2. Reavaliação módulo a módulo da cobertura (por quem usa), com exemplos sintéticos.
3. Relatório de conciliação preparado (somente leitura), sem alterar nada.
4. Restauração de backup demonstrada em ambiente isolado.
5. Decisão do fundador por módulo.

## 9. Dados envolvidos (LGPD)

O espelho contém registros inteiros em jsonb (clientes, contatos, orçamentos, valores). Qualquer cópia exportada é dado pessoal e financeiro: guardar fora do repositório público, criptografado, com prazo de retenção definido e acesso registrado (já existe `acessos_dados_pessoais`).

## 10. O que depende do Fernando

- Reabrir a seção 5.
- Decisão por módulo (qual, quando, quem executa).
- Responsável pela conciliação (CFO e contador nos módulos financeiros).
- Prazo de manutenção do espelho após o desligamento e decisão de custo da assinatura.
- Reavaliar a coluna "Cobertura" com a equipe que usa os módulos.

// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/independencia.js - nao editar a mao.
// INDEPENDENCIA DO ZOHO (CIO-05): mapa por modulo, o que depende do que, verificacoes tecnicas automaticas e o roteiro.
// Avaliacao tecnica do Claude, atualizada em 22/12/2026 (opiniao, revisar a cada entrega). DESLIGAR qualquer modulo continua
// decisao do fundador: aqui nada desliga nada, so mostra o caminho e confere o que falta.
// situacao: coberto (o VEOS ja faz o trabalho) | parcial (cobre parte) | nao (depende do Zoho) | fora (fora do espelho desde 21/12/2026)
// Sem DOM: usado pela tela e testado em tests/web/independencia.test.mjs.

export const MODULOS_ZOHO = [
  { produto: "books", modulo: "items", nome: "Produtos (itens)", situacao: "parcial", veos: "Catálogo único do VEOS (Catálogo → Catálogo único com o Zoho): cada item do Zoho vira um produto do VEOS, sem duplicar. Orçamento, estoque, compras e pedidos usam o catálogo do VEOS.", falta: "Estoque e compras ainda identificam o item pelo código do Zoho: produto criado só no VEOS (sem item do Zoho) não controla estoque. Mesclar o catálogo e decidir os duplicados." },
  { produto: "books", modulo: "estimates", nome: "Orçamentos", situacao: "parcial", veos: "Orçamento novo nasce no VEOS (montador, PDF, aceite → pedido, versões). Os antigos do Zoho servem de base de preços e podem ser retomados.", falta: "Os antigos continuam só no espelho: exportar a cópia (Ajustes → Exportar) antes de qualquer desligamento. Base de preços, diagnóstico do CFO e faturamento de 12 meses ainda leem o espelho." },
  { produto: "books", modulo: "contacts", nome: "Clientes e fornecedores", situacao: "fora", veos: "Cadastro próprio de clientes e fornecedores no VEOS (ficha única com orçamentos, pedidos, contas e contratos).", falta: "—" },
  { produto: "books", modulo: "salesorders", nome: "Pedidos de venda", situacao: "fora", veos: "Pedidos do VEOS (estoque, parcelas, NF, obra, margem).", falta: "—" },
  { produto: "books", modulo: "invoices", nome: "Faturas", situacao: "fora", veos: "NF registrada no pedido.", falta: "Emissão integrada de nota (decisão de custo)." },
  { produto: "books", modulo: "purchaseorders", nome: "Pedidos de compra", situacao: "fora", veos: "Compras do VEOS (faltas, recebimento, estoque).", falta: "—" },
  { produto: "books", modulo: "bills", nome: "Contas a pagar", situacao: "fora", veos: "Contas a pagar do VEOS.", falta: "—" },
  { produto: "books", modulo: "bankaccounts", nome: "Bancos", situacao: "fora", veos: "Caixa e extrato do VEOS (OFX/CSV, conciliação).", falta: "—" },
  { produto: "crm", modulo: "Leads", nome: "Leads", situacao: "fora", veos: "Funil do VEOS (Vender → Funil → Leads), com cadência de follow-up.", falta: "—" },
  { produto: "crm", modulo: "Deals", nome: "Negócios", situacao: "fora", veos: "Funil do VEOS (Vender → Funil → Negócios) com agenda de atividades e lembrete.", falta: "—" },
  { produto: "crm", modulo: "Tasks", nome: "Tarefas e atividades", situacao: "fora", veos: "Agenda de atividades do funil, tarefas do Radar e Gestão interna.", falta: "—" },
  { produto: "projects", modulo: "projects", nome: "Projetos e tarefas de obra", situacao: "fora", veos: "Obra no pedido (checklist, horas, aceite, garantia) e Projetos e caixa.", falta: "—" },
];

/** O que no VEOS ainda le ou grava algo do Zoho, e o que acontece se a sincronizacao for desligada (o espelho fica como arquivo). */
export const DEPENDENCIAS = [
  ["Montador de orçamento", "Custo de referência do item do Zoho quando o produto não tem custo", "Continua com o último custo lido (o espelho fica guardado)."],
  ["Estoque, compras e pedidos", "Código do item do Zoho como identificador do produto", "Itens já ligados seguem funcionando; produto novo só do VEOS não controla estoque."],
  ["Retomar orçamento do Zoho", "Orçamentos do espelho", "Continua funcionando com o espelho guardado (sem orçamentos novos do Zoho)."],
  ["Base de preços e diagnóstico do CFO", "Orçamentos antigos do espelho", "Continua com o histórico guardado."],
  ["Faturamento de 12 meses (Simples)", "Orçamentos aceitos do espelho", "Vai envelhecendo: passa a depender das notas registradas nos pedidos."],
  ["Visão geral (vendas aceitas)", "Orçamentos do Zoho + orçamentos do VEOS", "Sem efeito: as vendas novas já vêm do VEOS."],
  ["Edição no Zoho (Ajustes → Zoho)", "Grava no Zoho pela integração", "Deixa de existir (o Zoho vira só leitura do arquivo)."],
];

export const ROTEIRO_DESLIGAR = [
  "Decisão do fundador registrada na Biblioteca (qual módulo, a partir de quando). Sem essa decisão, nada é desligado.",
  "Verificações abaixo todas ok: catálogo único mesclado, duplicados decididos, cadastro pendente zerado e cópias exportadas.",
  "Congelar a escrita no Zoho (ninguém edita mais lá) e esperar uma sincronização completa para o espelho.",
  "Exportar a cópia (Ajustes → Exportar: produtos e orçamentos do Zoho, itens dos orçamentos e catálogo do VEOS) e conferir as contagens.",
  "Desligar a sincronização do módulo e manter o espelho como arquivo (somente leitura).",
  "Cancelar a assinatura do Zoho só depois de um ciclo completo sem uso (decisão de custo).",
];

export function resumoIndependencia(mods = MODULOS_ZOHO, contagem = () => 0) {
  const usados = mods.filter((m) => m.situacao !== "fora" && contagem(m.produto, m.modulo) > 0);
  const conta = (s) => usados.filter((m) => m.situacao === s).length;
  return { usados: usados.length, coberto: conta("coberto"), parcial: conta("parcial"), nao: conta("nao"), fora: mods.filter((m) => m.situacao === "fora").length };
}

const data = (iso) => (iso ? String(iso).slice(0, 10).split("-").reverse().join("/") : null);

/**
 * Verificacoes tecnicas a partir dos dados reais (GET /sistema/independencia). Cada uma: { id, titulo, ok (true|false), detalhe, acao? }.
 * ok=false nao e erro: e o que falta antes de qualquer desligamento.
 */
export function verificacoesIndependencia(d = {}) {
  const v = [];
  const c = d.catalogo ?? null;
  v.push(c ? { id: "catalogo", titulo: "Catálogo único: todo item do Zoho tem produto no VEOS", ok: c.pronto, detalhe: c.pronto ? `${c.itens_zoho} itens do Zoho no catálogo.` : `${c.novos + c.a_ligar} item(ns) para trazer e ${c.parecidos} parecido(s) com produtos do VEOS.`, acao: { href: "#/produtos", rotulo: "Abrir o catálogo" } }
    : { id: "catalogo", titulo: "Catálogo único", ok: false, detalhe: "não foi possível conferir o catálogo agora." });
  const rev = Number(d.duplicados_a_revisar ?? 0);
  v.push({ id: "duplicados", titulo: "Duplicados decididos (Zoho × VEOS)", ok: rev === 0, detalhe: rev ? `${rev} vínculo(s) esperando decisão.` : "nenhum vínculo esperando decisão.", acao: { href: "#/produtos/revisao", rotulo: "Revisar duplicados" } });
  const pend = Number(d.cadastro_pendente ?? 0);
  v.push({ id: "pendentes", titulo: "Nenhum item usado em orçamento sem cadastro", ok: pend === 0, detalhe: pend ? `${pend} item(ns) na fila de cadastro pendente.` : "fila de cadastro pendente zerada.", acao: { href: "#/produtos/pendentes", rotulo: "Cadastro pendente" } });
  const semItem = Number(d.produtos_sem_item ?? 0);
  v.push({ id: "estoque", titulo: "Produtos ativos com identificador de estoque", ok: semItem === 0, detalhe: semItem ? `${semItem} produto(s) ativo(s) só do VEOS: entram em orçamento, mas ainda não controlam estoque (o estoque usa o código do item do Zoho).` : "todo produto ativo tem identificador de estoque." });
  const exp = d.exportacoes ?? {};
  const faltam = ["zoho_produtos", "zoho_orcamentos", "zoho_orcamento_itens"].filter((k) => !exp[k]);
  v.push({ id: "exportacao", titulo: "Cópia exportada dos produtos e orçamentos do Zoho", ok: faltam.length === 0, detalhe: faltam.length ? `falta exportar: ${faltam.map((k) => ({ zoho_produtos: "produtos", zoho_orcamentos: "orçamentos", zoho_orcamento_itens: "itens dos orçamentos" }[k])).join(", ")}.` : `última cópia em ${data(Object.values(exp).sort().at(-1))}.`, acao: { href: "#/sistema/exportar", rotulo: "Exportar" } });
  const sync = (d.sync ?? []).filter((s) => s.produto === "books" && ["items", "estimates"].includes(s.modulo));
  const comErro = sync.filter((s) => s.erro || s.estado === "erro");
  v.push({ id: "sync", titulo: "Espelho do Zoho em dia (produtos e orçamentos)", ok: sync.length === 2 && !comErro.length, detalhe: !sync.length ? "sincronização sem registro." : comErro.length ? `com erro: ${comErro.map((s) => s.modulo).join(", ")}.` : `última leitura: ${sync.map((s) => `${s.modulo === "items" ? "produtos" : "orçamentos"} ${data(s.ultima_execucao_em) ?? "—"}`).join(" · ")}.` });
  const novosZoho = Number(d.orcamentos_zoho_30d ?? 0);
  v.push({ id: "uso", titulo: "Orçamentos novos sendo feitos no VEOS (não no Zoho)", ok: novosZoho === 0, detalhe: novosZoho ? `${novosZoho} orçamento(s) criado(s) no Zoho nos últimos 30 dias: a equipe ainda usa o Zoho.` : `nenhum orçamento novo no Zoho em 30 dias${d.orcamentos_veos_30d != null ? `; ${d.orcamentos_veos_30d} no VEOS` : ""}.` });
  const escritas = Number(d.escritas_zoho_30d ?? 0);
  v.push({ id: "escrita", titulo: "VEOS sem gravar no Zoho", ok: escritas === 0, detalhe: escritas ? `${escritas} gravação(ões) no Zoho pelo VEOS em 30 dias.` : "nenhuma gravação no Zoho em 30 dias." });
  return v;
}

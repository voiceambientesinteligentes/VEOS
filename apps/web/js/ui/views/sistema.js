// SISTEMA: saude do VEOS (direcao e tecnologia). Os alertas vem da mesma regra do banco que a
// vigia SIS_* usa a cada 10 min (alertas no setor Tecnologia e no Radar).
import { api } from "../../data/api.js";
import { formatDate, formatDateTime } from "../../domain/format.js";
import { alertaDoSistema, formatBytes, haQuanto, nomeAgendamento, quandoRoda, ultimaSincronizacao, usoLimite } from "../../domain/sistema.js";
import { nomeArquivo, paraCSV } from "../../domain/exportar.js";
import { legivel, noMeio } from "../../domain/texto.js";
import { clear, errorNotice, field, h, method, panel, stamp, stat, table } from "../dom.js";
import { CATALOGO } from "../../data/catalogo.js";
import { FERRAMENTA } from "../../data/ferramentas_ia.js";
import { emPalavras, SEV_ROTULO, SEV_TOM } from "../componentes.js";
import { nomeModulo, PRODUTOS } from "./zoho.js";

const ESTADO_SYNC = { desligado: ["Desligado (histórico)", "neutral"], ok: ["Em dia", "ok"], pendente: ["Pendente", "neutral"], listando: ["Lendo lista", "live"], detalhando: ["Lendo detalhes", "live"], erro: ["Erro", "risk"] };
const STATUS_CRON = { succeeded: ["Ok", "ok"], failed: ["Falhou", "risk"], running: ["Rodando", "live"], starting: ["Iniciando", "live"] };

const DIRETOR = Object.fromEntries(CATALOGO.map((s) => [s.id, s.nome]));
const VEREDITO_TOM = { OK: ["Conforme", "ok"], ATENCAO: ["Atenção", "warn"], CRITICO: ["Crítico", "risk"], SEM_DADOS: ["Sem dados", "neutral"] };
const RADAR_DO_PARECER = { OK: "nenhum alerta", SEM_DADOS: "nenhum alerta (vira pedido de complementação)", ATENCAO: "alerta MÉDIO", CRITICO: "alerta ALTO" };
const nTokens = (v) => Number(v ?? 0).toLocaleString("pt-BR");

const EVENTOS_AGENTES = {
  "*": "todos os eventos", "orcamento.criado": "orçamento criado", "pedido.criado": "pedido criado", "compra.criada": "compra criada", "cliente.criado": "cliente criado", "contrato_suporte.criado": "contrato de suporte criado",
  "email.problema": "problema em e-mail",
};
const nomeEvento = (e) => EVENTOS_AGENTES[e] ?? noMeio(legivel(String(e ?? "").replace(".", "_")));
const consultas = (l) => (l ?? []).map((x) => FERRAMENTA[x] ?? noMeio(legivel(x))).join(", ") || "nada";
/** Quem disparou a varredura das regras: "registro:fulano@..." -> "ao salvar um registro". */
const ORIGEM = { automatica: "automática", manual: "pedida na tela", registro: "ao salvar um registro" };
const MODO_ROTULO = { ativo: "Ativo (opina e gera alerta)", observacao: "Só observação (opina, sem alerta)", pausado: "Pausado (não acorda)" };

/** Controle por setor e evento: pausar, reativar ou deixar só em observação. Tudo fica na trilha. */
function controleDosAgentes(ag, agir, saida) {
  if (!ag.controle && ag.controle !== null) return null;
  if (ag.controle === null) return h("p", { class: "field-hint" }, "Controle por setor e evento: disponível depois da atualização do banco. Hoje todos os diretores estão ativos.");
  const setor = h("select", { class: "select", id: "ag-setor" }, ...Object.entries(DIRETOR).map(([id, nome]) => h("option", { value: id }, nome)));
  const evento = h("select", { class: "select", id: "ag-evento" }, ...Object.entries(EVENTOS_AGENTES).map(([e, nome]) => h("option", { value: e }, nome[0].toUpperCase() + nome.slice(1))));
  const modo = h("select", { class: "select", id: "ag-modo" }, ...Object.entries(MODO_ROTULO).map(([v, t]) => h("option", { value: v }, t)));
  const motivo = h("input", { class: "input", id: "ag-motivo", type: "text", maxlength: "300", autocomplete: "off" });
  const aplicar = h("button", { class: "btn btn-ghost", type: "button" }, "Aplicar");
  agir(aplicar, async () => { await api.sistemaAgenteControle({ setor_id: setor.value, evento_tipo: evento.value, modo: modo.value, motivo: motivo.value }); });
  return h("div", { class: "stack-s" }, h("h3", null, `Controle dos agentes (${ag.controle.filter((c) => c.modo !== "ativo").length} fora do modo ativo)`),
    ag.controle.length ? h("ul", { class: "list-plain" }, ag.controle.map((c) => h("li", null, `${DIRETOR[c.setor_id] ?? c.setor_id} · ${nomeEvento(c.evento_tipo)}: ${MODO_ROTULO[c.modo] ?? c.modo}${c.motivo ? ` — ${c.motivo}` : ""}`))) : h("p", { class: "result-empty" }, "Todos os diretores estão ativos."),
    h("div", { class: "form-grid" }, field(setor.id, "Diretor", setor), field(evento.id, "Quando", evento), field(modo.id, "O que ele faz", modo), field(motivo.id, "Motivo (opcional)", motivo)), h("div", { class: "row" }, aplicar));
}

/** Diretores-agentes de IA: tokens por diretor, pareceres com retorno (útil / errado / alarme falso) e lições. */
function painelAgentes(ag, recarregar) {
  if (!ag) return panel({ title: "Diretores-agentes (IA)" }, h("p", { class: "result-empty" }, "Não foi possível ler os dados dos agentes."));
  const ev = ag.eventos_7d ?? {};
  const saida = h("div", { role: "status" });
  const botao = (texto, tom = "ghost") => h("button", { class: `btn btn-${tom}`, type: "button" }, texto);
  const agir = (b, fn) => b.addEventListener("click", async () => {
    b.disabled = true;
    clear(saida);
    try { await fn(); await recarregar(); } catch (e) { saida.append(errorNotice(e.message)); b.disabled = false; }
  });
  const rot = { util: "Útil", errado: "Errado", alarme_falso: "Alarme falso" };
  // avaliar, ensinar, aprovar licao e mudar o modo dos agentes: so a direcao (tecnologia ve os numeros e os pareceres)
  const gerir = ag.pode_gerir !== false;
  const retornoDe = (p) => {
    if (!gerir) return p.retornos?.[0] ? h("p", { class: "field-hint" }, `Retorno da direção: ${rot[p.retornos[0].avaliacao]}${p.retornos[0].motivo ? ` · ${p.retornos[0].motivo}` : ""}`) : null;
    const r = p.retornos?.[0];
    const motivo = h("input", { class: "input", type: "text", maxlength: "600", autocomplete: "off", placeholder: "Por que? (obrigatório para Errado e Alarme falso; vira proposta de lição)", value: r?.motivo ?? "" });
    const mk = (av) => { const b = botao(rot[av]); b.setAttribute("aria-pressed", String(r?.avaliacao === av)); agir(b, async () => { if (av !== "util" && String(motivo.value).trim().length < 10) throw new Error("explique em pelo menos 10 letras para o diretor aprender"); await api.sistemaAgenteRetorno(p.id, { avaliacao: av, motivo: motivo.value }); }); return b; };
    return h("div", { class: "stack-s" }, h("div", { class: "row" }, mk("util"), mk("errado"), mk("alarme_falso")), motivo,
      r ? h("p", { class: "field-hint" }, `Seu retorno: ${rot[r.avaliacao]}${r.motivo ? ` · ${r.motivo}` : ""}`) : null);
  };
  const propostas = ag.licoes.filter((l) => l.estado === "proposta");
  const aprovadas = ag.licoes.filter((l) => l.estado === "aprovada");
  const setorSel = h("select", { class: "select", id: "ag-ensinar" }, ...Object.entries(DIRETOR).map(([id, nome]) => h("option", { value: id }, nome)));
  const textoLicao = h("textarea", { class: "input", id: "ag-licao", rows: "2", maxlength: "600", placeholder: "Uma regra ou um jeito de agir, em uma ou duas frases" });
  const ensinar = botao("Ensinar ao diretor", "primary");
  agir(ensinar, async () => { await api.sistemaLicaoCriar({ setor_id: setorSel.value, texto: textoLicao.value }); });
  const retPorSetor = Object.entries(ag.retorno_por_setor ?? {}).map(([st, c]) => `${DIRETOR[st] ?? st}: útil ${c.util ?? 0}, errado ${c.errado ?? 0}, alarme falso ${c.alarme_falso ?? 0}`).join(" · ");
  return panel({ title: "Diretores-agentes (IA)", subtitle: `Acordam sozinhos quando algo acontece (orçamento, pedido, compra, cliente, contrato, e-mail) e opinam; não decidem. Eventos nos últimos 7 dias: ${ev.feito ?? 0} atendidos, ${ev.pendente ?? 0} na fila, ${ev.falhou ?? 0} com falha.` },
    saida,
    ag.uso.length
      ? table({
        caption: "Tokens por diretor nos últimos 30 dias",
        head: ["Diretor", "Origem", "Execuções", "Tokens de entrada", "Tokens de saída", "Total"], align: ["", "", "r", "r", "r", "r"],
        rows: ag.uso.map((u) => [DIRETOR[u.setor_id] ?? u.setor_id ?? "—", u.origem === "evento" ? "sozinho (evento)" : "pergunta no site", `${u.execucoes_ok}/${u.execucoes}`, nTokens(u.tokens_entrada), nTokens(u.tokens_saida), h("strong", null, nTokens(u.tokens_total))]),
      })
      : h("p", { class: "result-empty" }, "Nenhuma execução de IA nos últimos 30 dias."),
    retPorSetor ? h("p", { class: "field-hint" }, `Seu retorno até agora — ${retPorSetor}`) : null,
    ag.pareceres.length
      ? h("div", { class: "stack-s" }, h("h3", null, "Últimos pareceres dados sozinhos (avalie para eles aprenderem)"), ...ag.pareceres.map((p) => {
        const [r, tom] = VEREDITO_TOM[p.veredito] ?? [p.veredito, "neutral"];
        return h("details", { class: "method" },
          h("summary", null, `${formatDateTime(p.criado_em)} · ${DIRETOR[p.setor_id] ?? p.setor_id} · ${[p.evento?.tipo ? nomeEvento(p.evento.tipo) : "", p.evento?.dados?.numero ?? p.evento?.dados?.codigo ?? ""].filter(Boolean).join(" ")} · `, stamp(r, tom), p.retornos?.length ? ` · ${rot[p.retornos[0].avaliacao]}` : ""),
          h("p", { class: "field-hint" }, `${p.motor ?? ""} · ${nTokens((p.uso?.entrada ?? 0) + (p.uso?.saida ?? 0))} tokens · opinião de IA, não decisão${p.ambiente && p.ambiente !== "producao" ? ` · ambiente: ${p.ambiente}` : ""}${p.modo === "observacao" ? " · só observação (sem alerta)" : ""}`),
          h("p", { class: "field-hint" }, `Gravidade do parecer: ${r}. No Radar vira: ${RADAR_DO_PARECER[p.veredito] ?? "nenhum alerta"} (são escalas diferentes: o parecer é a opinião do diretor; o Radar é a fila de atenção do setor).`),
          p.evidencia?.requer_revisao ? h("p", { class: "notice notice-warn" }, `Conclusão bloqueada para revisão: ${(p.evidencia.motivos_de_ajuste ?? []).join("; ")}`) : null,
          p.evidencia ? h("details", { class: "method" }, h("summary", null, "Evidência (como chegou a este parecer)"),
            h("ul", { class: "list-plain stack-s" },
              h("li", null, `Regra: ${/^agentes-(\d{4}-\d\d-\d\d)/.test(p.evidencia.regra_versao) ? `versão de ${formatDate(p.evidencia.regra_versao.slice(8, 18))}` : p.evidencia.regra_versao} · diretor: ${DIRETOR[p.evidencia.diretor] ?? p.evidencia.diretor}`),
              h("li", null, `Consultou: ${consultas(p.evidencia.campos_utilizados)}`),
              h("li", null, `Cálculo reproduzível com: ${consultas(p.evidencia.calculo_reproduzivel)}`),
              p.evidencia.lacunas?.length ? h("li", null, `Lacunas: ${p.evidencia.lacunas.join(" · ")}`) : null,
              p.evidencia.risco || p.evidencia.acao_sugerida ? h("li", null, `Risco: ${p.evidencia.risco ?? "—"} · ação sugerida: ${p.evidencia.acao_sugerida ?? "—"} · responsável: ${p.evidencia.responsavel_sugerido ?? "—"} · prazo: ${p.evidencia.prazo_sugerido ?? "—"}`) : null,
              h("li", null, `Decisão humana: ${p.evidencia.separacao?.decisao_humana ?? "—"}`))) : null,
          h("pre", { class: "texto-pre" }, emPalavras(p.texto)), retornoDe(p));
      }))
      : h("p", { class: "result-empty" }, "Nenhum parecer ainda: o próximo orçamento ou pedido novo acorda os diretores."),
    gerir ? controleDosAgentes(ag, agir, saida) : null,
    h("div", { class: "stack-s" }, h("h3", null, `Lições para os diretores (${propostas.length} esperando sua decisão, ${aprovadas.length} valendo)`),
      propostas.length
        ? h("ul", { class: "list-plain stack-s" }, propostas.map((l) => {
          if (!gerir) return h("li", null, h("strong", null, `${DIRETOR[l.setor_id] ?? l.setor_id}: `), l.texto, " ", stamp("aguardando a direção", "warn"));
          const ok = botao("Aprovar", "linha"), no = botao("Rejeitar");
          agir(ok, () => api.sistemaLicaoDecidir(l.id, "aprovar"));
          agir(no, () => api.sistemaLicaoDecidir(l.id, "rejeitar"));
          return h("li", { class: "row" }, h("span", null, h("strong", null, `${DIRETOR[l.setor_id] ?? l.setor_id}: `), l.texto), h("div", { class: "row" }, ok, no));
        }))
        : h("p", { class: "result-empty" }, "Nenhuma lição esperando decisão: elas nascem do seu retorno \"errado\" ou \"alarme falso\" nos pareceres."),
      aprovadas.length ? h("details", { class: "method" }, h("summary", null, `Lições valendo (${aprovadas.length})`), h("ul", { class: "list-plain stack-s" }, aprovadas.map((l) => h("li", null, h("strong", null, `${DIRETOR[l.setor_id] ?? l.setor_id}: `), l.texto)))) : null,
      gerir ? h("div", { class: "stack-s" }, field(setorSel.id, "Ensinar a qual diretor", setorSel), field(textoLicao.id, "O que ele deve aprender", textoLicao, "Vale já nos próximos pareceres e respostas do setor."), h("div", { class: "row" }, ensinar)) : null));
}

export async function telaSaude(root) {
  const conteudo = h("div", { class: "stack" });
  const atualizar = h("button", { class: "btn btn-ghost", type: "button" }, "Atualizar");
  root.append(conteudo);

  async function desenhar() {
    atualizar.disabled = true;
    let s;
    try {
      s = await api.sistemaSaude();
    } catch (e) {
      clear(conteudo).append(errorNotice(`Não foi possível ler a saúde do sistema: ${e.message}`));
      return;
    } finally {
      atualizar.disabled = false;
    }
    const ag = await api.sistemaAgentes().catch(() => null);
    const agora = Date.parse(s.agora) || Date.now();
    const banco = usoLimite(s.banco_bytes, s.limites.banco_bytes);
    const armBytes = s.armazenamento.reduce((t, b) => t + Number(b.bytes), 0);
    const arm = usoLimite(armBytes, s.limites.armazenamento_bytes);
    const ultSync = ultimaSincronizacao(s.zoho_modulos);
    const z = s.zoho_24h ?? {};

    clear(conteudo).append(
      panel({ title: "Situação agora", subtitle: `Lido ${formatDateTime(s.agora)}. A vigia confere a cada 10 minutos e avisa no Radar (setor Tecnologia).`, actions: atualizar },
        s.alertas.length
          ? h("ul", { class: "list-plain stack-s" }, s.alertas.map((a) => h("li", { class: `alerta alerta-${a.severidade.toLowerCase()}` },
            h("div", { class: "alerta-topo" }, stamp(SEV_ROTULO[a.severidade] ?? a.severidade, SEV_TOM[a.severidade])),
            h("p", { class: "alerta-titulo" }, alertaDoSistema(a.titulo)), h("p", { class: "alerta-texto" }, alertaDoSistema(a.mensagem)))))
          : h("p", { class: "notice notice-ok" }, "Tudo funcionando: nenhum alerta de banco, arquivos, sincronização, agendamentos ou varredura.")),
      h("div", { class: "grid-4" },
        stat("Banco de dados", `${formatBytes(s.banco_bytes)}`, h("span", null, stamp(`${banco.pct}% de ${formatBytes(s.limites.banco_bytes)}`, banco.tom))),
        stat("Arquivos (anexos)", formatBytes(armBytes), h("span", null, stamp(`${arm.pct}% de ${formatBytes(s.limites.armazenamento_bytes)}`, arm.tom))),
        stat("Zoho", s.zoho_conectado ? haQuanto(ultSync, agora) : "desconectado", s.zoho_conectado ? `última sincronização · ${z.chamadas ?? 0} chamadas em 24 h` : "conecte em Integrações"),
        stat("Usuários", String(s.usuarios.membros_ativos), `membros ativos · ${s.usuarios.contas} contas de login${s.usuarios.robos?.contas ? ` (sem os ${s.usuarios.robos.contas} usuários TESTE; ${s.usuarios.robos.membros_ativos} ativo(s))` : ""}`)),
      painelAgentes(ag, desenhar),
      panel({ title: "Sincronização do Zoho", subtitle: `Últimas 24 h: ${z.rodadas ?? 0} rodadas, ${z.chamadas ?? 0} chamadas à API, ${z.gravados ?? 0} registros gravados, ${z.rodadas_com_erro ?? 0} rodadas com erro. Desde 21/12/2026 só os produtos e os orçamentos do Books sincronizam; os outros módulos ficam como histórico (desligados).` },
        table({
          caption: "Estado por módulo",
          head: ["Produto", "Módulo", "Estado", "Registros", "Última execução", "Erro"],
          rows: [...s.zoho_modulos].sort((x, y) => Number(y.ativo !== false) - Number(x.ativo !== false)).map((m) => {
            const [rot, tom] = ESTADO_SYNC[m.ativo === false ? "desligado" : m.estado] ?? [m.estado, "neutral"];
            return [PRODUTOS[m.produto]?.nome ?? m.produto, nomeModulo(m.produto, m.modulo), stamp(rot, tom), m.total === null || m.total === undefined ? "—" : String(m.total), m.ultima_execucao_em ? haQuanto(m.ultima_execucao_em, agora) : "nunca", m.erro || "—"];
          }),
        }),
        s.zoho_erros.length
          ? h("details", { class: "method" }, h("summary", null, `Últimos erros registrados (${s.zoho_erros.length})`),
            h("ul", { class: "list-plain stack-s" }, s.zoho_erros.map((e) => h("li", null, h("strong", null, formatDateTime(e.em)), ` · ${(e.erros || []).join(" · ")}`))))
          : null),
      panel({ title: "Tarefas automáticas", subtitle: "O que o banco faz sozinho, com o horário de Brasília." },
        table({
          caption: "Tarefas automáticas",
          head: ["Tarefa", "Quando", "Situação", "Última vez", "Falhas em 24 h"],
          rows: s.agendamentos.map((j) => {
            const [rot, tom] = j.ultima ? STATUS_CRON[j.ultima.status] ?? [j.ultima.status, "neutral"] : ["Ainda não rodou", "neutral"];
            return [nomeAgendamento(j.nome), quandoRoda(j.quando), j.ativo ? stamp(rot, tom) : stamp("Desligado", "risk"), j.ultima ? haQuanto(j.ultima.inicio, agora) : "—", String(j.falhas_24h)];
          }),
        }),
        h("p", { class: "field-hint" }, `Chamadas feitas por essas tarefas nas últimas 6 h: ${s.http_6h.total}, com ${s.http_6h.falhas} falha(s).`)),
      panel({ title: "Maiores tabelas", subtitle: "Onde o espaço do banco está sendo usado." },
        table({ caption: "Tabelas", head: ["Tabela", "Tamanho", "Linhas (aprox.)"], align: ["", "r", "r"], rows: s.tabelas.map((t) => [legivel(t.tabela), formatBytes(t.bytes), Number(t.linhas).toLocaleString("pt-BR")]) })),
      panel({ title: "Varreduras das regras vivas" },
        s.varreduras.length
          ? table({ caption: "Últimas varreduras", head: ["Quando", "Origem", "Novos", "Resolvidos", "Ativos"], rows: s.varreduras.map((v) => [formatDateTime(v.em), ORIGEM[String(v.origem).split(":")[0]] ?? legivel(v.origem), String(v.novos), String(v.resolvidos), String(v.ativos)]) })
          : h("p", { class: "result-empty" }, "Nenhuma varredura registrada."),
        method("Limites e fontes", "Limites do plano gratuito do Supabase: banco 500 MB e arquivos 1 GB (supabase.com/pricing, conferido em 01/10/2026).",
          "Alertas: banco ou arquivos acima de 80%; sincronização do Zoho sem rodar há mais de 15 minutos; módulo do Zoho com erro; agendamento com falha ou desligado; 3 ou mais chamadas do agendador falhando em 6 h; nenhuma varredura em 26 h.",
          "Limite diário de chamadas da API do Zoho: depende do plano contratado no Zoho (não informado ao VEOS); o painel mostra o uso medido.")),
    );
  }
  atualizar.addEventListener("click", desenhar);
  await desenhar();
}

// ---------------------------------------------------------------- exportar (direcao; financas: parcelas, contas a pagar, notas e extrato)
const DESCRICAO = {
  pedidos: "Número, cliente, estado, valores, condição e datas de cada pedido.",
  pedido_itens: "Itens de cada pedido com quantidade, preço e custo.",
  parcelas: "Vencimento, valor, estado e recebimento de cada parcela.",
  notas_fiscais: "Notas registradas (NF-e e NFS-e) por pedido.",
  estoque: "Saldo físico, reservado e disponível por item, com custo médio.",
  estoque_movimentos: "Entradas, saídas, reservas, liberações e ajustes (trilha completa).",
  compras: "Compras registradas: fornecedor, pedido atendido, situação, previsão e total.",
  compra_itens: "Itens de cada compra com quantidade comprada, recebida e custo.",
  contas_pagar: "Parcelas de compras e contas avulsas: vencimento, valor, situação e pagamento.",
  movimentos_bancarios: "Extrato importado: data, valor, descrição, categoria do plano de contas e a parcela ou conta conciliada.",
  biblioteca: "Decisões, políticas, propostas, incidentes, aprendizados e referências (todas as versões).",
  produtos: "Catálogo único do VEOS: código, nome, marca, modelo, situação, custo, preço e o item do Zoho ligado.",
  zoho_produtos: "Cópia dos produtos do Zoho Books (SKU, unidade, preço e custo no Zoho). Guarde antes de qualquer desligamento.",
  zoho_orcamentos: "Cópia dos orçamentos do Zoho Books (número, data, cliente, situação e total).",
  zoho_orcamento_itens: "Uma linha por item de cada orçamento do Zoho (quantidade, preço e total).",
};

export async function telaExportar(root, baixar = baixarArquivo) {
  const { conjuntos } = await api.sistemaExportar();
  const saida = h("div", { role: "status" });
  const itens = conjuntos.map((c) => {
    const b = h("button", { class: "btn btn-ghost", type: "button" }, "Baixar CSV");
    b.addEventListener("click", async () => {
      b.disabled = true;
      clear(saida);
      try {
        const d = await api.sistemaExportar(c.id);
        baixar(nomeArquivo(c.id), paraCSV(d.colunas, d.linhas));
        saida.append(h("p", { class: `notice ${d.truncado ? "notice-warn" : "notice-ok"}` }, `${c.nome}: ${d.linhas.length} linha(s) exportada(s)${d.truncado ? " (limite de 10.000: as mais recentes)" : ""}.`));
      } catch (e) {
        saida.append(errorNotice(`${c.nome}: ${e.message}`));
      } finally {
        b.disabled = false;
      }
    });
    return h("li", { class: "panel panel-tight row" }, h("div", { class: "stack-s exportar-texto" }, h("strong", null, c.nome), h("span", { class: "field-hint" }, DESCRICAO[c.id] ?? "")), b);
  });
  root.append(
    panel({ title: "Exportar dados", subtitle: "Planilhas para abrir no Excel (separador ponto e vírgula, acentos preservados)." },
      saida, h("ul", { class: "list-plain stack-s" }, itens),
      method("Sobre os arquivos", "O arquivo é gerado no seu navegador e baixado direto no seu computador; nada é enviado a terceiros.",
        "Contém dados reais da empresa: guarde em local seguro e não compartilhe fora da equipe.",
        "Cópia de segurança completa do banco: semanal, criptografada, pelo GitHub Actions (ver Saúde do sistema).")),
  );
}

function baixarArquivo(nome, conteudo) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: "text/csv;charset=utf-8" }));
  const a = h("a", { href: url, download: nome });
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}

// ---------------------------------------------------------------- LGPD: acessos a dados pessoais (direcao; leitura tambem para tecnologia e pessoas)
const ACAO = { leitura: "Leitura", exportacao: "Exportação", edicao: "Edição" };
const FICHA = { pedido: ["Pedido", "pedidos"], cliente: ["Cliente", "clientes"], orcamento: ["Orçamento", "orcamentos"] };
const LISTA = {
  "cfo:diagnostico:orcamentos": "Diagnóstico de orçamentos", "comercial:base": "Base de clientes", "comercial:clientes": "Lista de clientes", meta_eventos: "Mensagens do Instagram e do WhatsApp",
  "produtos:mesclagem": "Itens do Zoho trazidos para o catálogo", "setor:pessoas": "Registros do setor Pessoas", "sistema:membros": "Lista de usuários",
};
/** O recurso gravado no banco ("zoho:books.contacts:48", "exportar:pedidos") como a pessoa le, com o link da ficha. */
const RECURSO = (r) => {
  const [tipo, ...partes] = String(r).split(":"), resto = partes.join(":");
  if (LISTA[r]) return LISTA[r];
  if (FICHA[tipo]) return h("a", { href: `#/${FICHA[tipo][1]}/${resto}` }, FICHA[tipo][0]);
  if (tipo === "zoho") { const [produto, modulo] = partes[0] === "estimate" ? ["books", "estimates"] : partes[0].split("."); return h("a", { href: `#/zoho/${produto}/${modulo}/${partes[1]}` }, `Ficha do Zoho: ${nomeModulo(produto, modulo)}`); }
  if (tipo === "exportar") return `Exportação: ${noMeio(legivel(resto))}`;
  if (tipo === "cliente-arquivo") return "Arquivo de cliente";
  if (tipo === "instalacao") return `Instalação ${resto}`;
  if (tipo === "caixa") return `Caixa: ${resto}`;
  if (tipo === "produtos") return `Produto novo ${partes[1] ?? ""}`.trim();
  return r;
};
export async function telaAcessos(root) {
  const conteudo = h("div", { class: "stack" });
  const pessoa = h("select", { class: "select", id: "ac-pessoa" }, h("option", { value: "" }, "Todas as pessoas"));
  root.append(panel({ title: "Acessos a dados pessoais", subtitle: "Quem abriu fichas de clientes e contatos, pedidos (dados do cliente) e quem exportou dados. Registro permanente (LGPD).", actions: field("ac-pessoa", "Pessoa", pessoa) }, conteudo));
  let primeira = true;
  async function desenhar() {
    const d = await api.sistemaAcessos(pessoa.value);
    if (primeira) { pessoa.append(...d.membros.map((m) => h("option", { value: m.user_id }, m.nome))); primeira = false; }
    clear(conteudo).append(d.acessos.length
      ? table({ caption: "Últimos acessos", head: ["Quando", "Pessoa", "Ação", "O quê"], rows: d.acessos.map((x) => [formatDateTime(x.em), x.nome, ACAO[x.acao] ?? x.acao, RECURSO(x.recurso)]) })
      : h("p", { class: "result-empty" }, "Nenhum acesso registrado."),
      method("Sobre o registro", "Leitura de ficha de cliente/contato/lead/conta do Zoho, abertura de pedido e exportação de dados ficam registradas com pessoa e horário; o registro não pode ser alterado nem apagado.",
        "Edições no Zoho pelo VEOS ficam na trilha própria das escritas. Política de retenção e termo de uso interno: propostas na Biblioteca, aguardando decisão."));
  }
  pessoa.addEventListener("change", desenhar);
  await desenhar();
}

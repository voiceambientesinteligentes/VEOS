// INSTALACOES: a pasta tecnica de cada imovel. Uma tela com o essencial no topo (onde parou e o que falta) e o resto em
// abas. Cada gesto salva sozinho uma revisao; conflito com outra pessoa nunca apaga nada.
import { api, ApiError } from "../../data/api.js";
import { gerarKit, previaDoPainel } from "../../data/kit.js";
import { hojeSP as hoje } from "../../domain/dia.js";
import { backupRecomendado, controlesDoMorador, diferencas, ETAPAS, FASES, itemVazio, LIMITE_NUVEM, localizar, MODO_EXPLICA, MODOS, motivoSemKit, PARES, passosDoModo, pendencias, SITUACOES_TESTE, tamanhoLegivel, TIPOS_ARQUIVO, usaCentralLocal } from "../../domain/instalacao.js";
import { campoDoCadastro, PAPEIS } from "../../domain/cadastro_cliente.js";
import { finalizarEntrega, travaDaEntrega } from "../../domain/entrega_casa.js";
import { formatDateTime } from "../../domain/format.js";
import { legivel } from "../../domain/texto.js";
import { linkBancada } from "../../kit/veos.js";
import { manterAberto } from "../calma.js";
import { abreForm } from "../abre_form.js";
import { clear, errorNotice, field, h, panel, stamp } from "../dom.js";
import { verBackupCasa } from "./backup_casa.js";
import { verEntregaCasa } from "./entrega_casa.js";

const TOM = { Planejada: "neutral", "Em bancada": "warn", "Pronta para visita": "warn", Instalada: "ok", Aceita: "ok" };
const dataBR = (d) => (d ? String(d).slice(0, 10).split("-").reverse().join("/") : "");
const botao = (texto, cls = "ghost", extra = {}) => h("button", { class: `btn btn-${cls}`, type: "button", ...extra }, texto);
const entrada = (id, valor = "", extra = {}) => h("input", { class: "input", id, type: "text", autocomplete: "off", value: valor ?? "", ...extra });
const escolha = (id, opcoes, atual) => h("select", { class: "select", id }, opcoes.map((o) => { const [v, t] = Array.isArray(o) ? o : [o, o]; return h("option", { value: v, selected: v === atual }, t); }));
const baixar = (nome, conteudo, tipo) => { const u = URL.createObjectURL(new Blob([conteudo], { type: tipo })), a = h("a", { href: u, download: nome }); document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 5000); };
const textoPendencias = (p) => (p.lista.length ? `Falta ${p.lista[0]}${p.lista.length > 1 ? ` e mais ${p.lista.length - 1}` : ""}` : p.feitos < p.total ? `${p.feitos} de ${p.total} passos feitos` : "Tudo feito");

const cartao = (k) => h("a", { class: "in-cartao", href: `#/instalacoes/${k.id}` },
  h("span", { class: "in-cartao-topo" }, h("strong", null, k.imovel.nome), stamp(k.etapa, TOM[k.etapa])),
  h("span", { class: "muted" }, k.cliente.nome), h("span", { class: "in-cartao-pe" }, textoPendencias(k.pendencias), h("small", { class: "codigo-ref" }, k.codigo)));

// ---------------------------------------------------------------- preparar
/** Formulario curto: cliente (se ainda nao se sabe), imovel e modalidade. */
export function formPreparar({ cliente = null, imoveis = [], vinculos = {}, nomeSugerido = "" } = {}) {
  let escolhido = cliente;
  const saida = h("div", { role: "status" }), chave = crypto.randomUUID();
  const busca = entrada("in-cliente", nomeSugerido, { placeholder: "Nome ou código do cliente", role: "combobox", "aria-expanded": "false" }), achados = h("div", { class: "in-achados" });
  const imovel = escolha("in-imovel", [["", "Outro imóvel"]], ""), nome = entrada("in-nome", "", { placeholder: "Ex.: Casa principal", maxlength: 120 }), endereco = entrada("in-endereco", "", { placeholder: "Opcional", maxlength: 300 });
  const campoNome = field("in-nome", "Nome do imóvel", nome), campoEnd = field("in-endereco", "Endereço", endereco), campoImovel = field("in-imovel", "Imóvel", imovel);
  const ajustar = () => { campoNome.hidden = campoEnd.hidden = Boolean(imovel.value); };
  const carregarImoveis = (lista) => { clear(imovel).append(...lista.map((i) => h("option", { value: i.id }, i.nome)), h("option", { value: "" }, "Outro imóvel")); campoImovel.hidden = !lista.length; ajustar(); };
  carregarImoveis(imoveis);
  imovel.addEventListener("change", ajustar);
  let t;
  const procurar = async () => {
    try {
      const { clientes } = await api.instalacaoClientes(busca.value.trim());
      clear(achados).append(...(clientes.length ? clientes.slice(0, 6).map((c) => { const b = botao(`${c.nome} · ${c.codigo}`); b.addEventListener("click", async () => {
        escolhido = c; busca.value = c.nome; clear(achados);
        const r = await api.instalacoes({ cliente: c.id }).catch(() => ({ imoveis_sem_instalacao: [] }));
        carregarImoveis(r.imoveis_sem_instalacao); nome.focus();
      }); return b; }) : [h("p", { class: "field-hint" }, "Nenhum cliente com esse nome. Cadastre em Clientes.")]));
    } catch (e) { clear(achados).append(errorNotice(e.message)); }
  };
  busca.addEventListener("input", () => { escolhido = null; clearTimeout(t); t = setTimeout(procurar, 300); });
  const modos = h("fieldset", { class: "in-modos" }, h("legend", { class: "field-label" }, "Como a casa vai funcionar"), MODOS.map((m, i) => h("label", { class: "in-modo" }, h("input", { type: "radio", name: "in-modo", value: m, checked: i === 0 }), h("span", null, h("strong", null, m), h("small", null, MODO_EXPLICA[m])))));
  const luzes = h("input", { type: "checkbox", id: "in-luzes", checked: true });
  const enviar = h("button", { class: "btn btn-primary", type: "submit" }, "Preparar instalação");
  const form = h("form", { class: "stack-s in-preparar" }, cliente ? null : h("div", null, field("in-cliente", "Cliente", busca), achados), campoImovel, campoNome, campoEnd, modos,
    h("label", { class: "in-marca" }, luzes, h("span", null, "Já criar dez luzes (L01 a L10)")), h("div", { class: "row" }, enviar), saida);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    clear(saida);
    if (!escolhido) { saida.append(errorNotice("Escolha o cliente na lista.")); if (!achados.firstChild) procurar(); return; }
    enviar.disabled = true;
    try {
      const r = await api.instalacaoCriar({ ...vinculos, cliente_id: escolhido.id, imovel_id: imovel.value || undefined, imovel_nome: nome.value.trim(), imovel_endereco: endereco.value.trim(), modo: form.querySelector("[name=in-modo]:checked").value, luzes: luzes.checked ? 10 : 0 }, chave);
      location.hash = `#/instalacoes/${r.id}`;
    } catch (err) { saida.append(errorNotice(err.message)); enviar.disabled = false; }
  });
  if (!cliente && nomeSugerido) procurar();
  return form;
}

/** Painel "Imoveis e instalacoes" para a ficha do cliente, do projeto e do pedido. Nunca derruba a tela que o hospeda. */
export function painelInstalacoes({ cliente = null, projetoId = null, pedidoId = null, nomeSugerido = "" }) {
  const corpo = h("div", { class: "stack-s" }, h("p", { class: "muted" }, "Carregando…")), acoes = h("div", { class: "row" }), novo = h("div", { class: "da-vez" });
  const el = panel({ title: "Instalações", actions: acoes }, corpo, novo);
  el.id = "instalacoes";
  api.instalacoes({ cliente: cliente?.id, projeto: projetoId, pedido: pedidoId }).then((r) => {
    clear(corpo).append(r.instalacoes.length ? h("div", { class: "in-cartoes" }, r.instalacoes.map((k) => {
      const c = cartao(k);
      c.append(h("span", { class: "in-abrir" }, r.pode.ver ? "Abrir instalação" : "Em andamento com a equipe técnica"));
      if (!r.pode.ver) { c.removeAttribute("href"); }
      return c;
    })) : h("p", { class: "result-empty" }, "Nenhum imóvel preparado ainda."));
    if (r.instalacoes.length) manterAberto(el);
    if (!r.pode.editar) return;
    const b = botao(r.instalacoes.length ? "Preparar outro imóvel" : "Preparar instalação", r.instalacoes.length ? "ghost" : "linha");
    b.addEventListener("click", () => { clear(novo).append(formPreparar({ cliente: cliente ?? r.cliente ?? null, imoveis: r.imoveis_sem_instalacao, nomeSugerido, vinculos: { projeto_id: projetoId ?? undefined, pedido_id: pedidoId ?? undefined, orcamento_id: r.cliente?.orcamento_id } })); novo.querySelector("input:not([hidden])")?.focus(); });
    acoes.append(b);
  }).catch((e) => { if (e.status === 403) el.remove(); else clear(corpo).append(errorNotice(e.message)); });
  return el;
}

// ---------------------------------------------------------------- lista
export async function telaInstalacoes(root) {
  const novo = h("div"), lista = h("div", { "aria-live": "polite" }), bNovo = botao("Preparar instalação", "primary");
  const busca = h("input", { class: "input", id: "in-busca", type: "search", placeholder: "Cliente, imóvel ou código", "aria-label": "Buscar instalação", autocomplete: "off" });
  let pode = null, t;
  const desenhar = async () => {
    try {
      const r = await api.instalacoes({ busca: busca.value.trim() });
      pode = r.pode; bNovo.hidden = !pode.editar;
      clear(lista).append(r.instalacoes.length ? h("div", { class: "in-cartoes" }, r.instalacoes.map(cartao)) : h("p", { class: "result-empty" }, busca.value.trim() ? "Nada encontrado." : "Nenhuma instalação ainda. Prepare a primeira."));
    } catch (e) { clear(lista).append(errorNotice(e.message)); }
  };
  abreForm(bNovo, novo, () => panel({ title: "Preparar instalação" }, formPreparar()));
  busca.addEventListener("input", () => { clearTimeout(t); t = setTimeout(desenhar, 250); });
  root.append(h("div", { class: "row in-barra" }, busca, bNovo), novo, lista);
  await desenhar();
  if (new URLSearchParams(location.hash.split("?")[1] ?? "").get("novo") && pode?.editar) bNovo.click();
}

// ---------------------------------------------------------------- pasta do imovel
const ABAS = [["passos", "Passos"], ["equipamentos", "Equipamentos"], ["planta", "Planta"], ["backup", "Backup"], ["entrega", "Entrega"], ["arquivos", "Arquivos"], ["casa", "Levar para a casa"], ["suporte", "Suporte"]];

export async function telaInstalacao(root, id, signal) {
  let d = await api.instalacao(id), ficha = structuredClone(d.ficha), base = d.instalacao.revisao, aba = "passos", foco = null, fila = Promise.resolve(), espera = null;
  const telaBackup = {}, telaEntrega = {};
  const q = new URLSearchParams(location.hash.split("?")[1] ?? "");
  if (ABAS.some(([a]) => a === q.get("aba"))) aba = q.get("aba");
  const editar = d.pode.editar;
  const topo = h("div"), abas = h("div", { class: "in-abas", role: "tablist", "aria-label": "Partes da instalação" }), corpo = h("div", { class: "stack", role: "tabpanel" }), estado = h("p", { class: "in-estado", role: "status" }), aviso = h("div");
  root.append(topo, aviso, abas, corpo);

  const dizer = (t) => { estado.textContent = t; };
  // junta gestos seguidos numa revisao so e nunca manda duas gravacoes ao mesmo tempo
  function salvar(agora = false) {
    clearTimeout(espera);
    dizer("Salvando…");
    const ir = () => { espera = null; fila = fila.then(gravar); return fila; };
    if (agora) return ir();
    espera = setTimeout(ir, 700);
    return null;
  }
  async function gravar() {
    const enviado = structuredClone(ficha);
    try {
      const r = await api.instalacaoSalvar(id, { base, ficha: enviado });
      base = r.revisao; d.ficha = r.ficha; clear(aviso);
      dizer(`Salvo · revisão ${base}`); desenharTopo();
      return true;
    } catch (e) {
      if (e instanceof ApiError && e.status === 409) await conflito();
      else if (e instanceof ApiError && e.status === 422) { // o servidor nao deixou finalizar: volta a etapa e mostra o que falta
        ficha.etapa = d.ficha.etapa; if (!d.ficha.passos.kit_aceite) delete ficha.passos.kit_aceite;
        dizer("Entrega não finalizada"); aba = "entrega"; desenhar(); clear(aviso).append(errorNotice(e.message));
      }
      else { dizer("Não salvou"); clear(aviso).append(errorNotice(e.message)); }
      return false;
    }
  }
  async function conflito() {
    const novo = await api.instalacao(id), dif = diferencas(novo.ficha, ficha);
    dizer("Esperando sua decisão");
    const minha = botao("Ficar com a minha", "primary"), dela = botao(`Ficar com a revisão ${novo.instalacao.revisao}`);
    minha.addEventListener("click", () => { base = novo.instalacao.revisao; clear(aviso); salvar(true); });
    dela.addEventListener("click", () => { d = novo; ficha = structuredClone(novo.ficha); base = novo.instalacao.revisao; clear(aviso); dizer(""); desenhar(); });
    clear(aviso).append(h("div", { class: "notice notice-warn", role: "alert" }, h("p", null, h("strong", null, "Outra pessoa salvou esta ficha antes de você. "), dif.length ? `O que muda na sua: ${dif.slice(0, 6).join("; ")}.` : "As duas estão iguais."), h("p", { class: "field-hint" }, "A versão que não ficar continua no histórico."), h("div", { class: "row" }, minha, dela)));
  }
  const soltar = (e) => { if (espera) { e.preventDefault(); salvar(true); } };
  addEventListener("beforeunload", soltar);
  signal?.addEventListener("abort", () => { removeEventListener("beforeunload", soltar); if (espera) salvar(true); });
  const recarregar = async () => { await fila; d = await api.instalacao(id); ficha = structuredClone(d.ficha); base = d.instalacao.revisao; desenhar(); };

  /** Finaliza, ou leva para a aba Entrega, que diz o que falta e abre o backup. Sem o backup a entrega nao fecha (e a unica trava). */
  function finalizar() {
    if (travaDaEntrega(ficha, d.arquivos)) dizer("Falta o backup para finalizar");
    else { ficha = finalizarEntrega(ficha, { hoje: hoje(), por: d.eu }); salvar(); }
    aba = "entrega"; desenhar();
  }
  function desenharTopo() {
    const k = d.instalacao, p = pendencias(ficha, { arquivos: d.arquivos, solicitacoes: d.solicitacoes });
    const etapa = escolha("in-etapa", ETAPAS, ficha.etapa);
    etapa.disabled = !editar; etapa.setAttribute("aria-label", "Etapa");
    etapa.addEventListener("change", () => { if (etapa.value === "Aceita") return finalizar(); ficha.etapa = etapa.value; salvar(); if (aba === "entrega") desenhar(); });
    clear(topo).append(h("div", { class: "in-topo" },
      h("div", null, h("a", { class: "in-volta", href: ["direcao", "financas", "vendas", "marketing", "posvenda"].includes(d.papel) ? `#/clientes/${k.cliente_id}` : "#/instalacoes" }, `‹ ${k.cliente.nome}`), h("h1", null, k.imovel.nome), h("p", { class: "muted" }, `${k.codigo} · ${ficha.modo}${k.imovel.endereco ? ` · ${k.imovel.endereco}` : ""}`)),
      h("div", { class: "in-topo-lado" }, etapa, estado)),
      h("p", { class: "in-falta" }, p.lista.length ? h("strong", null, "Falta: ") : null, p.lista.length ? `${p.lista.join(", ")}.` : `${p.feitos} de ${p.total} passos feitos.`));
  }

  // ---- passos
  function verPassos() {
    const passos = passosDoModo(ficha.modo), modo = escolha("in-modo-atual", MODOS, ficha.modo);
    modo.disabled = !editar;
    modo.addEventListener("change", () => { ficha.modo = modo.value; salvar(); desenhar(); });
    return [...FASES.map((f) => [f, passos.filter((p) => p.fase === f)]).filter(([, l]) => l.length).map(([f, l]) => {
      const feitos = l.filter((p) => ficha.passos[p.id]).length;
      return h("details", { class: "in-fase", open: feitos < l.length }, h("summary", null, h("strong", null, f), h("span", { class: "muted" }, `${feitos} de ${l.length}`)),
        l.map((p) => {
          const c = h("input", { type: "checkbox", checked: Boolean(ficha.passos[p.id]), disabled: !editar });
          c.addEventListener("change", () => { if (p.id === "kit_aceite" && c.checked) return finalizar(); if (c.checked) ficha.passos[p.id] = { em: hoje(), por: d.eu }; else delete ficha.passos[p.id]; salvar(); });
          return h("label", { class: "in-marca" }, c, h("span", null, p.texto, ficha.passos[p.id]?.em ? h("small", null, `${dataBR(ficha.passos[p.id].em)}${ficha.passos[p.id].por ? ` · ${ficha.passos[p.id].por}` : ""}`) : null));
        }));
    }), h("details", { class: "in-fase" }, h("summary", null, h("strong", null, "Dados da obra")), verObra(), field("in-modo-atual", "Modalidade", modo, MODO_EXPLICA[ficha.modo]), ...campoFicha(), ...campoVinculos())];
  }
  // o que ja esta na ficha do cliente e serve a quem instala: quem chamar, como entrar, o que ja tem
  function verObra() {
    const o = d.obra ?? {}, papel = (p) => PAPEIS.find(([k]) => k === p)?.[1] ?? "Contato";
    const linhas = [...(o.pessoas ?? []).map((p) => [papel(p.papel), [p.nome, p.telefone, p.email].filter(Boolean).join(" · ")]), ...["acesso", "internet", "quadro_rack", "ja_tem", "sistemas", "area_m2", "pavimentos", "entrega_prevista"].filter((k) => o[k]).map((k) => [campoDoCadastro(k)[1], k === "entrega_prevista" ? dataBR(o[k]) : o[k]])];
    return linhas.length ? h("dl", { class: "zoho-grade" }, linhas.map(([k, v]) => h("div", { class: "zoho-campo" }, h("dt", null, k), h("dd", null, v)))) : null;
  }
  const campoFicha = () => [["responsavel", "Responsável", 1], ["plataforma", "Ferramenta usada (Home Assistant, SMHUB, Zigbee, Alexa, própria...)", 1], ["automacao", "Automação feita nesta casa", 3], ["rede", usaCentralLocal(ficha.modo) ? "Central, coordenador, rede e portas" : "Echo, hub e titular da conta", 3], ["notas", "Observações e aceite", 3]].map(([k, t, linhas]) => {
    const c = linhas === 1 ? entrada(`in-${k}`, ficha[k]) : h("textarea", { class: "textarea", id: `in-${k}`, rows: linhas, value: ficha[k] });
    c.disabled = !editar;
    c.addEventListener("change", () => { ficha[k] = c.value; salvar(); });
    return field(`in-${k}`, t, c, k === "rede" ? "Não escreva senha aqui: anote só onde ela está guardada." : null);
  });
  function campoVinculos() {
    const k = d.instalacao, lista = [["orcamento_id", "Orçamento", d.opcoes.orcamentos.map((o) => [o.id, `${o.numero} · ${legivel(o.estado)}`])], ["pedido_id", "Pedido / OS", d.opcoes.pedidos.map((p) => [p.id, `${p.numero} · ${p.estado}`])], ["projeto_id", "Projeto", d.projeto && !d.opcoes.projetos.length ? [[d.projeto.id, `${d.projeto.codigo} · ${d.projeto.nome}`]] : d.opcoes.projetos.map((p) => [p.id, `${p.codigo} · ${p.nome}`])]];
    return lista.filter(([, , o]) => o.length).map(([campo, nome, o]) => {
      const c = escolha(`in-${campo}`, [["", "Sem vínculo"], ...o], k[campo] ?? "");
      c.disabled = !editar;
      c.addEventListener("change", async () => { try { await api.instalacaoAcao(id, "vinculos", { [campo]: c.value || null }); await recarregar(); dizer("Vínculo salvo"); } catch (e) { clear(aviso).append(errorNotice(e.message)); } });
      return field(`in-${campo}`, nome, c);
    });
  }

  // ---- equipamentos
  function verEquipamentos() {
    const busca = h("input", { class: "input", type: "search", id: "in-acha", placeholder: "Nome, ambiente ou etiqueta", "aria-label": "Achar equipamento" }), lista = h("div", { class: "in-lista" }), area = h("div", { class: "da-vez" });
    const linhas = () => {
      const itens = busca.value.trim() ? localizar(ficha, busca.value) : ficha.itens.map((i, n) => ({ ...i, numero: n + 1 }));
      const grupos = Map.groupBy ? Map.groupBy(itens, (i) => i.ambiente || "Sem ambiente") : itens.reduce((m, i) => m.set(i.ambiente, [...(m.get(i.ambiente) ?? []), i]), new Map());
      clear(lista).append(...(itens.length ? [...grupos].flatMap(([amb, l]) => [h("h3", null, amb), ...l.map((i) => {
        const b = h("button", { class: "in-item", type: "button" }, h("span", { class: `in-bola ${i.situacao}`, "aria-hidden": "true" }), h("span", null, h("strong", null, i.nome), h("small", null, [i.identificador, i.modelo, i.entidade || "sem entidade", i.par === "sem_par" ? "sem par na central" : i.par === "provavel" ? "par a confirmar" : null].filter(Boolean).join(" · "))), h("span", { class: "in-item-lado" }, i.situacao === "falha" ? "Falhou" : i.situacao === "ok" ? "Funcionou" : "Sem teste", i.x !== "" ? " · na planta" : ""));
        b.addEventListener("click", () => abrir(i.uid));
        return b;
      })]) : [h("p", { class: "result-empty" }, busca.value.trim() ? "Nada encontrado." : "Nenhum equipamento ainda.")]));
    };
    const abrir = (uid) => { clear(area).append(formItem(uid, () => { clear(area); linhas(); })); area.scrollIntoView({ block: "nearest" }); area.querySelector("input")?.focus({ preventScroll: true }); };
    busca.addEventListener("input", linhas);
    const novo = botao("Adicionar equipamento", "primary");
    novo.addEventListener("click", () => abrir(null));
    linhas();
    if (foco) { const f = foco; foco = null; queueMicrotask(() => abrir(f)); }
    return [h("div", { class: "row in-barra" }, busca, editar ? novo : null), area, lista];
  }
  function formItem(uid, fechar) {
    const atual = ficha.itens.find((i) => i.uid === uid), i = { ...(atual ?? itemVazio()) }, saida = h("div", { role: "status" });
    const orc = d.orcamento_itens.map((o) => [`${o.ordem}. ${o.nome}`, `${o.ordem}. ${o.nome}`]);
    const c = {
      nome: entrada("it-nome", i.nome, { required: true }), ambiente: entrada("it-ambiente", i.ambiente === "Definir ambiente" ? "" : i.ambiente, { required: true, list: "it-ambientes" }), identificador: entrada("it-ident", i.identificador), entidade: entrada("it-ent", i.entidade, { placeholder: "light.sala", spellcheck: "false" }),
      modelo: entrada("it-modelo", i.modelo), ponto: entrada("it-ponto", i.ponto), orc_item: orc.length ? escolha("it-orc", [["", "Sem vínculo"], ...(i.orc_item && !orc.some(([v]) => v === i.orc_item) ? [[i.orc_item, i.orc_item]] : []), ...orc], i.orc_item) : entrada("it-orc", i.orc_item),
      funcao: entrada("it-func", i.funcao), situacao: escolha("it-sit", SITUACOES_TESTE, i.situacao), teste: entrada("it-teste", i.teste),
      alexa_nome: entrada("it-alexa", i.alexa_nome), alexa_comando: entrada("it-comando", i.alexa_comando), canal: entrada("it-canal", i.canal, { placeholder: "L2" }), entidade_nome: entrada("it-ent-nome", i.entidade_nome), origem: entrada("it-origem", i.origem), origem_nome: entrada("it-origem-nome", i.origem_nome), par: escolha("it-par", PARES, i.par),
    };
    const local = h("input", { type: "checkbox", checked: i.local, id: "it-local" });
    for (const x of [...Object.values(c), local]) x.disabled = !editar;
    const salvarB = h("button", { class: "btn btn-primary", type: "submit" }, "Salvar"), fecharB = botao("Fechar"), mapa = botao(i.x !== "" ? "Ver na planta" : "Marcar na planta"), tirar = botao("Retirar");
    fecharB.addEventListener("click", fechar);
    const mudar = async () => { dizer("Salvando…"); const ok = await salvar(true); if (ok) fechar(); return ok; };
    const guardar = () => {
      const antes = { ...i };
      for (const [k, el] of Object.entries(c)) i[k] = el.value.trim();
      i.local = local.checked;
      if ((antes.situacao !== i.situacao || antes.teste !== i.teste) && i.situacao) i.testado_em = hoje();
      if (atual) Object.assign(atual, i); else ficha.itens.push(i);
    };
    const f = h("form", { class: "stack-s" }, h("datalist", { id: "it-ambientes" }, [...new Set(ficha.itens.map((x) => x.ambiente))].map((a) => h("option", { value: a }))),
      h("div", { class: "form-grid" }, field("it-nome", "Nome que o cliente usa", c.nome), field("it-ambiente", "Ambiente", c.ambiente), field("it-ident", "Etiqueta, IEEE ou série", c.identificador), field("it-modelo", "Marca e modelo", c.modelo), field("it-ponto", "Circuito ou posição", c.ponto), field("it-ent", "Entidade na central", c.entidade), field("it-orc", "Item do orçamento", c.orc_item), field("it-func", "O que faz", c.funcao), field("it-sit", "Teste", c.situacao, i.testado_em ? `Último em ${dataBR(i.testado_em)}` : null), field("it-teste", "Resultado e limitações", c.teste)),
      h("details", { open: Boolean(i.par || i.alexa_nome) }, h("summary", null, "Na Alexa"), h("div", { class: "form-grid" }, field("it-alexa", "Nome na Alexa", c.alexa_nome), field("it-comando", "Frase que funciona", c.alexa_comando), field("it-canal", "Canal ou tecla", c.canal), field("it-ent-nome", "Nome na central", c.entidade_nome), field("it-origem", "Aplicativo ou skill de origem", c.origem), field("it-origem-nome", "Nome no aplicativo de origem", c.origem_nome), field("it-par", "Par com a central", c.par, "Confirmado só depois de falar com a Alexa e ver a entidade mudar."))),
      usaCentralLocal(ficha.modo) ? null : h("label", { class: "in-marca" }, local, h("span", null, "Também tem integração local confirmada", h("small", null, "Só assim ele aparece no painel VOICE."))),
      h("div", { class: "row" }, editar ? salvarB : null, atual ? mapa : null, fecharB, editar && atual ? tirar : null), saida);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const copia = structuredClone(ficha.itens);
      guardar();
      clear(saida);
      if (!(await mudar())) { if (!aviso.querySelector(".notice-warn")) { ficha.itens = copia; const erro = aviso.firstChild; if (erro) saida.append(erro); } }
    });
    mapa.addEventListener("click", () => { foco = i.uid; aba = "planta"; desenhar(); });
    tirar.addEventListener("click", () => { if (!confirm(`Retirar ${i.nome} desta instalação? As revisões anteriores continuam guardadas.`)) return; ficha.itens = ficha.itens.filter((x) => x.uid !== i.uid); mudar(); });
    return panel({ title: atual ? i.nome : "Novo equipamento" }, f);
  }

  // ---- planta
  function verPlanta() {
    const plantas = d.arquivos.filter((a) => a.tipo === "Planta" && a.na_nuvem && !a.detalhe.arquivado);
    if (!plantas.length) return [h("p", { class: "result-empty" }, "Anexe a planta em PNG ou JPEG para marcar os pontos."), daFichaDoCliente(true), editar ? campoArquivo("Planta") : null];
    const alvo = ficha.itens.find((i) => i.uid === foco);
    let sel = plantas.find((p) => p.sha256 === alvo?.planta) ?? plantas[0];
    const qual = escolha("in-planta", plantas.map((p) => [p.sha256, p.nome]), sel.sha256), quem = escolha("in-quem", [["", "Escolha para marcar"], ...ficha.itens.map((i) => [i.uid, `${i.nome} · ${i.ambiente}${i.x !== "" ? " ✓" : ""}`])], foco ?? "");
    const quadro = h("div", { class: "in-quadro" }), cartaoItem = h("div", { class: "in-cartao-item", "aria-live": "polite" });
    const mostrar = (uid) => {
      foco = uid;
      const i = ficha.itens.find((x) => x.uid === uid);
      for (const m of quadro.querySelectorAll(".in-ponto")) m.classList.toggle("ativo", m.dataset.uid === uid);
      if (!i) return clear(cartaoItem);
      const ficha1 = botao("Abrir ficha");
      ficha1.addEventListener("click", () => { foco = uid; aba = "equipamentos"; desenhar(); });
      clear(cartaoItem).append(h("strong", null, i.nome), h("span", { class: "muted" }, [i.ambiente, i.identificador, i.modelo, i.ponto, i.entidade].filter(Boolean).join(" · ")), h("span", null, i.situacao ? `${i.situacao === "ok" ? "Funcionou" : "Falhou"}${i.testado_em ? ` em ${dataBR(i.testado_em)}` : ""}${i.teste ? `: ${i.teste}` : ""}` : "Sem teste registrado"), ...(i.x === "" ? [h("span", { class: "field-hint" }, "Ainda sem posição: clique na planta.")] : []), ficha1);
    };
    const pontos = () => {
      for (const m of quadro.querySelectorAll(".in-ponto")) m.remove();
      ficha.itens.forEach((i, n) => {
        if (i.planta !== sel.sha256 || i.x === "") return;
        const m = h("button", { class: `in-ponto ${i.situacao}`, type: "button", "aria-label": `${i.nome}, ${i.ambiente}`, title: i.nome, dataset: { uid: i.uid } }, String(n + 1));
        m.style.left = `${i.x}%`; m.style.top = `${i.y}%`;
        m.addEventListener("click", (e) => { e.stopPropagation(); quem.value = i.uid; mostrar(i.uid); });
        quadro.append(m);
      });
      mostrar(foco);
    };
    const abrir = async () => {
      clear(quadro).append(h("p", { class: "muted" }, "Abrindo a planta…"));
      try {
        const { url } = await api.instalacaoAcao(id, `arquivos/${sel.id}/link`);
        const img = h("img", { alt: `Planta ${sel.nome}`, src: url });
        img.addEventListener("error", () => clear(quadro).append(h("p", { class: "notice" }, "Este arquivo não abre como imagem. Anexe a planta em PNG ou JPEG para marcar os pontos.")));
        img.addEventListener("click", (e) => {
          const i = ficha.itens.find((x) => x.uid === quem.value);
          if (!editar || !i) { if (editar) quem.focus(); return; }
          const r = img.getBoundingClientRect();
          Object.assign(i, { planta: sel.sha256, x: (((e.clientX - r.left) / r.width) * 100).toFixed(2), y: (((e.clientY - r.top) / r.height) * 100).toFixed(2) });
          foco = i.uid; pontos(); salvar();
        });
        clear(quadro).append(img); pontos();
      } catch (e) { clear(quadro).append(errorNotice(e.message)); }
    };
    qual.addEventListener("change", () => { sel = plantas.find((p) => p.sha256 === qual.value); abrir(); });
    quem.addEventListener("change", () => mostrar(quem.value));
    abrir();
    return [h("div", { class: "row in-barra" }, plantas.length > 1 ? field("in-planta", "Pavimento", qual) : null, field("in-quem", "Equipamento", quem, editar ? "Escolha e clique no ponto da planta." : null)), cartaoItem, quadro];
  }

  // ---- arquivos
  function campoArquivo(tipoFixo = null) {
    const arq = h("input", { type: "file", id: "in-arquivo", class: "input", required: true, accept: tipoFixo === "Planta" ? "image/png,image/jpeg,image/webp" : null }), tipo = escolha("in-tipo", TIPOS_ARQUIVO, tipoFixo ?? "Planta"), versao = entrada("in-versao", "", { placeholder: "Ex.: Home Assistant 2026.12" }), saida = h("p", { class: "field-hint", role: "status" }), enviar = h("button", { class: "btn btn-primary", type: "submit" }, "Anexar");
    const campoV = field("in-versao", "Versão da central", versao), ajustar = () => { campoV.hidden = tipo.value !== "Backup"; };
    tipo.addEventListener("change", ajustar); ajustar();
    const f = h("form", { class: "stack-s" }, h("div", { class: "form-grid" }, tipoFixo ? null : field("in-tipo", "Tipo", tipo), field("in-arquivo", tipoFixo ?? "Arquivo", arq), campoV), h("div", { class: "row" }, enviar), saida);
    f.addEventListener("submit", async (e) => {
      e.preventDefault();
      const a = arq.files[0];
      if (!a) return;
      enviar.disabled = true;
      try {
        if (a.size > 1024 * 1024 * 1024) throw new Error("Arquivo acima de 1 GB: guarde só na bancada.");
        saida.textContent = "Conferindo o arquivo…";
        const buf = await a.arrayBuffer(), sha256 = [...new Uint8Array(await crypto.subtle.digest("SHA-256", buf))].map((b) => b.toString(16).padStart(2, "0")).join("");
        saida.textContent = `Enviando ${tamanhoLegivel(a.size)}…`;
        const r = await api.instalacaoArquivo(id, { tipo: tipo.value, nome: a.name, tamanho: a.size, sha256, mime: a.type || "application/octet-stream", so_bancada: a.size > LIMITE_NUVEM, detalhe: tipo.value === "Backup" ? { versao: versao.value } : {} }, buf);
        await recarregar();
        dizer(r.repetido ? "Este arquivo já estava aqui" : r.so_bancada ? "Acima de 50 MB: registrado, mas a cópia fica só na bancada" : "Arquivo guardado");
      } catch (x) { saida.textContent = x.message; enviar.disabled = false; }
    });
    return f;
  }
  function linhaArquivo(a, melhor) {
    const baixarB = botao("Baixar"), testado = botao("Restauração testada"), arquivar = botao("Arquivar");
    baixarB.addEventListener("click", async () => {
      const w = window.open("", "_blank");
      try { const { url } = await api.instalacaoAcao(id, `arquivos/${a.id}/link`), fim = `${url}&download=${encodeURIComponent(a.nome)}`; if (w) { w.opener = null; w.location = fim; } else location.assign(fim); } catch (e) { w?.close(); clear(aviso).append(errorNotice(e.message)); }
    });
    const detalhe = async (x) => { try { await api.instalacaoAcao(id, `arquivos/${a.id}`, { detalhe: x }); await recarregar(); } catch (e) { clear(aviso).append(errorNotice(e.message)); } };
    testado.addEventListener("click", () => detalhe({ restauracao_testada: true })); arquivar.addEventListener("click", () => detalhe({ arquivado: true }));
    return h("li", { class: "in-arquivo" }, h("div", null, h("strong", null, a.nome), a.id === melhor?.id ? stamp("Use este", "ok") : null, h("small", null, [formatDateTime(a.enviado_em), tamanhoLegivel(a.tamanho), a.quem, a.detalhe.versao, `ficha na revisão ${a.revisao}`, a.tipo === "Backup" ? (a.detalhe.restauracao_testada ? "restauração testada" : "restauração ainda não testada") : null, a.na_nuvem ? null : "só na bancada (acima de 50 MB)"].filter(Boolean).join(" · "))),
      h("div", { class: "row" }, a.na_nuvem && (editar || a.tipo !== "Backup") ? baixarB : null, editar && a.tipo === "Backup" && !a.detalhe.restauracao_testada ? testado : null, editar ? arquivar : null));
  }
  /** Planta, projetos e fotos que ja estao no cadastro do cliente: abre ou traz para esta casa, sem enviar de novo. */
  function daFichaDoCliente(soPlanta = false) {
    const l = (d.arquivos_cliente ?? []).filter((a) => !a.na_casa && (!soPlanta || a.tipo === "Planta" || a.tipo.startsWith("Projeto")));
    if (!l.length) return null;
    return h("section", null, h("h3", null, "Da ficha do cliente"), h("ul", { class: "in-arquivos" }, l.map((a) => {
      const abrir = botao("Abrir"), usar = botao("Usar nesta casa");
      abrir.addEventListener("click", async () => { const w = window.open("", "_blank"); try { const { url } = await api.instalacaoAcao(id, `arquivos-cliente/${a.id}/link`); if (w) { w.opener = null; w.location = url; } else location.assign(url); } catch (e) { w?.close(); clear(aviso).append(errorNotice(e.message)); } });
      usar.addEventListener("click", async () => { usar.disabled = true; try { await api.instalacaoAcao(id, `arquivos-cliente/${a.id}/usar`); await recarregar(); dizer("Arquivo trazido para esta casa"); } catch (e) { usar.disabled = false; clear(aviso).append(errorNotice(e.message)); } });
      return h("li", { class: "in-arquivo" }, h("div", null, h("strong", null, a.nome), h("small", null, `${a.tipo}${a.tem_arquivo ? "" : " · link"}`)), h("div", { class: "row" }, abrir, editar && a.tem_arquivo ? usar : null));
    })));
  }
  function verBackup() {
    return [verBackupCasa({ editar, tela: telaBackup, ficha: () => ficha, trocar: (f) => { ficha = f; }, d: () => d, salvar, dizer, irPara: (x) => { aba = x; desenhar(); }, erro: () => { const t = aviso.querySelector(".notice-risk")?.textContent ?? null; if (t) clear(aviso); return t; } })];
  }
  const verEntrega = () => [verEntregaCasa({ id, editar, tela: telaEntrega, ficha: () => ficha, trocar: (f) => { ficha = f; }, d: () => d, salvar, dizer, irPara: (x) => { aba = x; desenhar(); } })];
  function verArquivos() {
    const vivos = d.arquivos.filter((a) => !a.detalhe.arquivado), melhor = backupRecomendado(vivos), velhos = d.arquivos.length - vivos.length;
    return [editar ? h("details", { class: "in-fase", open: !vivos.length }, h("summary", null, h("strong", null, "Anexar arquivo")), campoArquivo()) : null,
      ...["Backup", ...TIPOS_ARQUIVO.filter((t) => t !== "Backup")].map((t) => [t, vivos.filter((a) => a.tipo === t)]).filter(([, l]) => l.length).map(([t, l]) => h("section", null, h("h3", null, t === "Backup" ? "Backups" : t), h("ul", { class: "in-arquivos" }, l.map((a) => linhaArquivo(a, melhor))))),
      daFichaDoCliente(), vivos.length ? null : h("p", { class: "result-empty" }, "Nenhum arquivo ainda."), velhos ? h("p", { class: "field-hint" }, `${velhos} arquivado(s) no histórico.`) : null].filter(Boolean);
  }

  // ---- levar para a casa: bancada + kit
  function verCasa() {
    const sem = motivoSemKit(ficha), n = controlesDoMorador(ficha).length, saida = h("div", { role: "status" }), ult = d.bancada.find((b) => b.sincronizado_em), ativa = d.bancada.some((b) => b.ativo);
    const kit = botao("Baixar kit", sem ? "ghost" : "primary", { disabled: Boolean(sem) }), previa = botao("Ver o painel do morador"), area = h("div");
    kit.addEventListener("click", async () => { try { baixar(`kit-${d.instalacao.codigo}-r${base}.zip`, await gerarKit({ titulo: d.instalacao.imovel.nome, ficha }), "application/zip"); } catch (e) { clear(aviso).append(errorNotice(e.message)); } });
    previa.addEventListener("click", () => { location.hash = `#/instalacoes/${id}/painel`; });
    const conectar = botao(ativa ? "Conectar outra bancada" : "Abrir na bancada", sem ? "primary" : "ghost"), encerrar = botao("Encerrar acesso da bancada");
    conectar.addEventListener("click", async () => {
      clear(saida);
      try { const { codigo } = await api.instalacaoAcao(id, "bancada"), a = linkBancada({ codigo, texto: "Conectar este computador" }); a.className = "btn btn-primary"; kit.className = conectar.className = "btn btn-ghost"; saida.append(h("p", null, "Com a bancada ligada neste computador, clique em até 10 minutos:"), a); } catch (e) { saida.append(errorNotice(e.message)); }
    });
    encerrar.addEventListener("click", async () => { try { await api.instalacaoAcao(id, "bancada/revogar"); await recarregar(); } catch (e) { saida.append(errorNotice(e.message)); } });
    return [
      panel({ title: "Painel do morador" }, sem ? h("p", null, sem) : h("p", null, `${n} controle${n > 1 ? "s" : ""} em ${new Set(controlesDoMorador(ficha).map((i) => i.ambiente)).size} ambiente(s). O kit leva só os controles da casa.`), h("div", { class: "row" }, kit, sem ? null : previa), area),
      panel({ title: "Bancada do escritório" }, ult ? h("p", null, `Revisão ${ult.revisao_sincronizada} sincronizada em ${formatDateTime(ult.sincronizado_em)} (${ult.estacao}).`, ult.revisao_sincronizada !== base ? h("strong", null, ` O VEOS já está na revisão ${base}: sincronize de novo na bancada.`) : " Está igual ao VEOS.") : h("p", { class: "muted" }, "Leva a ficha e os arquivos para o computador da oficina e traz de volta."),
        editar ? h("div", { class: "row" }, conectar, ativa ? encerrar : null) : null, saida)];
  }

  // ---- suporte: protocolo que falta + historico
  const ENVIO = { enviado: ["Com o Claude", "ok"], falha: ["E-mail não saiu", "risk"] }, NAO_SAIU = ["E-mail não saiu", "warn"];
  function verSuporte() {
    const modelo = entrada("sp-modelo", "", { required: true, placeholder: "Marca e modelo" }), funcao = entrada("sp-funcao", "", { required: true, placeholder: "Ex.: controlar o volume" }), detalhe = h("textarea", { class: "textarea", id: "sp-det", rows: 3 }), saida = h("div", { role: "status" });
    const f = h("form", { class: "stack-s" }, h("div", { class: "form-grid" }, field("sp-modelo", "Equipamento", modelo), field("sp-funcao", "O que falta saber fazer", funcao)), field("sp-det", "O que já foi testado", detalhe, "Sem senhas."), h("div", { class: "row" }, h("button", { class: "btn btn-primary", type: "submit" }, "Pedir ao Claude")), saida);
    f.addEventListener("submit", async (e) => { e.preventDefault(); clear(saida); try { const r = await api.instalacaoAcao(id, "solicitacoes", { modelo: modelo.value, funcao: funcao.value, detalhe: detalhe.value }); await recarregar(); if (r.aviso) clear(aviso).append(errorNotice(`Pedido registrado, mas o e-mail não saiu: ${r.aviso}`)); else dizer(r.reaproveitado ? "O VEOS já tinha este passo a passo" : r.repetido ? "Já estava pedido" : "Pedido enviado ao Claude"); } catch (x) { saida.append(errorNotice(x.message)); } });
    const linhas = d.solicitacoes.map((s) => {
      const [t, tom] = ENVIO[s.envio] ?? NAO_SAIU, enviar = botao("Tentar de novo", "linha"), resposta = botao("Registrar resposta"), erro = h("div", { role: "status" });
      enviar.addEventListener("click", async () => { enviar.disabled = true; try { const r = await api.instalacaoAcao(id, `solicitacoes/${s.id}/enviar`); await recarregar(); if (r?.aviso) clear(aviso).append(errorNotice(r.aviso)); } catch (e) { const m = e.message; await recarregar(); clear(aviso).append(errorNotice(m)); } });
      resposta.addEventListener("click", async () => { const r = prompt("O que foi respondido?"); if (!r?.trim()) return; try { await api.instalacaoAcao(id, `solicitacoes/${s.id}/resolver`, { retorno: r }); await recarregar(); } catch (e) { erro.append(errorNotice(e.message)); } });
      return h("li", { class: "in-arquivo" }, h("div", null, h("strong", null, `${s.modelo} · ${s.funcao}`), s.estado === "resolvida" ? stamp("Respondido", "ok") : stamp(t, tom), h("small", { class: "in-resposta" }, s.estado === "resolvida" ? s.retorno : [s.enviada_em ? `enviado em ${formatDateTime(s.enviada_em)}` : null, s.simulado ? "simulado" : null, s.erro_envio].filter(Boolean).join(" · ")), erro),
        editar && s.estado === "aberta" ? h("div", { class: "row" }, s.envio !== "enviado" ? enviar : null, resposta) : null);
    });
    const hist = h("ul", { class: "list-plain stack-s" }, d.eventos.map((e) => h("li", { class: "field-hint" }, `${formatDateTime(e.em)} · ${e.quem} · ${e.texto}`)));
    const revs = h("div", { class: "stack-s" }, d.revisoes.map((r) => { const b = botao(`Revisão ${r.revisao} · ${r.resumo ?? ""}`); b.addEventListener("click", async () => { try { const x = await api.instalacaoRevisao(id, r.revisao), dif = diferencas(x.ficha, ficha); clear(alvo).append(h("p", { class: "notice" }, `Da revisão ${r.revisao} para agora: ${dif.length ? dif.join("; ") : "nada mudou"}.`)); } catch (e) { clear(alvo).append(errorNotice(e.message)); } }); return h("div", null, b, h("small", { class: "muted" }, ` ${formatDateTime(r.em)} · ${r.quem} · ${r.origem === "bancada" ? `bancada ${r.estacao ?? ""}` : r.origem === "ia" ? "pela IA" : "VEOS"}`)); })), alvo = h("div", { "aria-live": "polite" });
    return [linhas.length ? h("section", null, h("h3", null, "Pedidos de protocolo"), h("ul", { class: "in-arquivos" }, linhas)) : null,
      editar ? h("details", { class: "in-fase", open: !linhas.length }, h("summary", null, h("strong", null, "Falta um passo a passo?"), h("span", { class: "muted" }, "Pedir ao Claude")), f) : null,
      h("details", { class: "in-fase" }, h("summary", null, h("strong", null, "Histórico"), h("span", { class: "muted" }, `${d.eventos.length} registros`)), hist),
      h("details", { class: "in-fase" }, h("summary", null, h("strong", null, "Revisões da ficha"), h("span", { class: "muted" }, `atual: ${base}`)), alvo, revs),
      d.vizinhas.length ? h("section", null, h("h3", null, "Outros imóveis deste cliente"), h("div", { class: "row" }, d.vizinhas.map((v) => h("a", { class: "btn btn-ghost", href: `#/instalacoes/${v.id}` }, v.imovel.nome)))) : null];
  }

  function desenhar() {
    desenharTopo();
    clear(abas).append(...ABAS.map(([a, t]) => { const b = h("button", { class: "in-aba", type: "button", role: "tab", "aria-selected": String(a === aba) }, t); b.addEventListener("click", () => { aba = a; desenhar(); }); return b; }));
    clear(corpo).append(...({ passos: verPassos, equipamentos: verEquipamentos, planta: verPlanta, backup: verBackup, entrega: verEntrega, arquivos: verArquivos, casa: verCasa, suporte: verSuporte })[aba]().filter(Boolean));
  }
  desenhar();
}

/** Previa em tela cheia do que o morador vai ver. */
export async function telaPainelMorador(root, id) {
  const d = await api.instalacao(id), sem = motivoSemKit(d.ficha);
  root.append(h("p", { class: "in-previa" }, h("a", { href: `#/instalacoes/${id}?aba=casa` }, "‹ Voltar"), h("span", { class: "muted" }, "Prévia do painel do morador · nada é acionado")), sem ? h("p", { class: "notice" }, sem) : h("div", { class: "in-moldura" }, await previaDoPainel(d.instalacao.imovel.nome, d.ficha)));
}

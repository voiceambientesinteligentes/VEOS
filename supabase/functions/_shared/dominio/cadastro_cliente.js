// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/cadastro_cliente.js - nao editar a mao.
// CADASTRO COMPLETO DO CLIENTE (25/12/2026): um checklist so, por etapa do atendimento, que se marca sozinho com o que ja esta
// no VEOS (dados, pessoas da obra, arquivos, orcamento, pedido, instalacao, backup da casa). Faltar algo e AVISO, nunca trava.
// Cada item tem a pergunta pronta, para o cadastro ser preenchido por voz (IA do VEOS, Muse, Claude) ou na tela.
// Sem E/S: usado pela tela, pela API (copia em _shared/dominio) e pelo MCP.

import { FASES_OBRA, ORIGENS, rotulo, TIPOS_IMOVEL } from "./clientes.js";
import { numeroDigitado } from "./compras.js";
import { ehEmailDaVoice, emailsDoTexto } from "./contas_email.js";

/** Dados alem das colunas do cliente. [chave, rotulo, tipo, limite, dica]. tipo: texto | area | data | numero | simnao. */
export const CAMPOS_CADASTRO = [
  ["nascimento", "Data de nascimento", "data", 10], ["rg_ie", "RG ou inscrição estadual", "texto", 40], ["representante", "Quem assina pela empresa", "texto", 200, "Nome e CPF."],
  ["cep", "CEP da obra", "texto", 9], ["endereco", "Endereço de cobrança", "texto", 300, "Se for diferente do da obra."],
  ["area_m2", "Área (m²)", "numero", 8], ["pavimentos", "Pavimentos", "numero", 3], ["entrega_prevista", "Entrega prevista da obra", "data", 10],
  ["moradores", "Quem mora na casa", "area", 500, "Adultos, crianças, idosos, animais."], ["sistemas", "O que ele quer automatizar", "area", 1000, "Luz, cortina, ar, som, segurança, irrigação..."],
  ["incomodos", "O que incomoda hoje", "area", 1000], ["sensacoes", "Como ele quer se sentir em casa", "area", 1000], ["ja_tem", "O que já tem instalado", "area", 1000, "Marcas, aplicativos, Echos, câmeras."],
  ["investimento", "Quanto pretende investir", "texto", 120], ["internet", "Internet e Wi-Fi da casa", "area", 500, "Operadora, velocidade, onde fica o modem. Nunca a senha."],
  ["quadro_rack", "Quadro elétrico e rack", "area", 500, "Onde ficam e se tem neutro nas caixas."], ["acesso", "Como entrar na obra", "area", 500, "Horário, portaria, quem abre. Nunca a senha."],
  ["autoriza_imagem", "Autoriza usar fotos da obra", "simnao", 3],
  ["emails_voice", "E-mail da VOICE (conta da Alexa)", "texto", 300, "O endereço criado para a casa. O que chega nele aparece em E-mails dos clientes."],
];
const CAMPO = new Map(CAMPOS_CADASTRO.map((c) => [c[0], c]));
export const PAPEIS = [["arquiteto", "Arquiteto ou designer"], ["construtora", "Construtora ou engenheiro"], ["eletricista", "Eletricista"], ["marcenaria", "Marcenaria"], ["decide", "Quem decide"], ["acesso", "Quem libera a entrada"], ["outro", "Outro"]];
/** Arquivos do cliente. tecnico = quem instala tambem ve (na pasta da casa). O resto fica so com direcao, financas, vendas e pos-venda. */
export const ARQUIVOS_CLIENTE = [
  { tipo: "Planta", tecnico: true }, { tipo: "Projeto elétrico", tecnico: true }, { tipo: "Projeto luminotécnico", tecnico: true }, { tipo: "Projeto de interiores", tecnico: true }, { tipo: "Outro projeto", tecnico: true },
  { tipo: "Foto da obra", tecnico: true }, { tipo: "Orçamento de terceiros" }, { tipo: "Contrato" }, { tipo: "Documento" },
];
export const TIPOS_ARQUIVO_CLIENTE = ARQUIVOS_CLIENTE.map((a) => a.tipo);
export const TIPOS_DO_TECNICO = ARQUIVOS_CLIENTE.filter((a) => a.tecnico).map((a) => a.tipo);
export const TERCEIROS = "Orçamento de terceiros";

export const ETAPAS_CADASTRO = [["contato", "Primeiro contato"], ["visita", "Visita e projeto"], ["proposta", "Proposta e contrato"], ["automacao", "Automação e backup"], ["entrega", "Entrega"]];
/** de = de onde vem: coluna do cliente, cadastro (acima), pessoa (papel), arquivo (tipos) ou auto (o VEOS ja sabe). */
export const ITENS_CADASTRO = [
  { id: "nome", etapa: "contato", nome: "Nome completo", de: "coluna", pergunta: "Qual é o nome completo do cliente?" },
  { id: "telefone", etapa: "contato", nome: "Telefone / WhatsApp", de: "coluna", pergunta: "Qual é o telefone com DDD?" },
  { id: "email", etapa: "contato", nome: "E-mail", de: "coluna", pergunta: "Qual é o e-mail?" },
  { id: "origem", etapa: "contato", nome: "Como chegou", de: "coluna", lista: ORIGENS, pergunta: "Como ele chegou até a VOICE?" },
  { id: "parceiro", etapa: "contato", nome: "Quem indicou", de: "coluna", pergunta: "Quem indicou (arquiteto, designer, construtora)?" },
  { id: "decide", etapa: "contato", nome: "Quem decide", de: "pessoa", papel: "decide", coluna: "contato_nome", pergunta: "Quem decide a compra?" },
  { id: "cidade", etapa: "contato", nome: "Cidade", de: "coluna", pergunta: "Em que cidade fica o imóvel?" },
  { id: "tipo_imovel", etapa: "contato", nome: "Tipo de imóvel", de: "coluna", lista: TIPOS_IMOVEL, pergunta: "É casa, apartamento, casa de praia ou comercial?" },
  { id: "fase_obra", etapa: "contato", nome: "Fase da obra", de: "coluna", lista: FASES_OBRA, pergunta: "Em que fase está a obra?" },

  { id: "endereco_obra", etapa: "visita", nome: "Endereço da obra", de: "coluna", pergunta: "Qual é o endereço da obra?" },
  { id: "cep", etapa: "visita", nome: "CEP", de: "cadastro", opcional: true, pergunta: "Qual é o CEP?" },
  { id: "planta", etapa: "visita", nome: "Planta do projeto", de: "arquivo", tipos: ["Planta"], pergunta: "Ele tem a planta? Mande o arquivo ou o link." },
  { id: "projetos", etapa: "visita", nome: "Projetos (elétrico, luz, interiores)", de: "arquivo", tipos: ["Projeto elétrico", "Projeto luminotécnico", "Projeto de interiores", "Outro projeto"], pergunta: "Tem projeto elétrico, de iluminação ou de interiores?" },
  { id: "fotos", etapa: "visita", nome: "Fotos da obra", de: "arquivo", tipos: ["Foto da obra"], pergunta: "Tem fotos da obra, do quadro e das caixas?" },
  { id: "terceiros", etapa: "visita", nome: "Orçamento de terceiros", de: "arquivo", tipos: [TERCEIROS], pergunta: "Ele já fez orçamento com outra empresa? Qual, quanto deu e o que incluía?" },
  { id: "arquiteto", etapa: "visita", nome: "Arquiteto ou designer", de: "pessoa", papel: "arquiteto", pergunta: "Quem é o arquiteto ou designer? Nome e telefone." },
  { id: "construtora", etapa: "visita", nome: "Construtora ou engenheiro", de: "pessoa", papel: "construtora", pergunta: "Quem é a construtora ou o engenheiro? Nome e telefone." },
  { id: "eletricista", etapa: "visita", nome: "Eletricista", de: "pessoa", papel: "eletricista", pergunta: "Quem é o eletricista? Nome e telefone." },
  { id: "area_m2", etapa: "visita", nome: "Área (m²)", de: "cadastro", pergunta: "Quantos metros quadrados tem?" },
  { id: "pavimentos", etapa: "visita", nome: "Pavimentos", de: "cadastro", opcional: true, pergunta: "Quantos pavimentos?" },
  { id: "entrega_prevista", etapa: "visita", nome: "Entrega prevista da obra", de: "cadastro", pergunta: "Quando a obra fica pronta?" },
  { id: "sistemas", etapa: "visita", nome: "O que ele quer automatizar", de: "cadastro", pergunta: "O que ele quer automatizar: luz, cortina, ar, som, segurança?" },
  { id: "incomodos", etapa: "visita", nome: "O que incomoda hoje", de: "cadastro", pergunta: "O que mais incomoda na casa hoje?" },
  { id: "sensacoes", etapa: "visita", nome: "Como ele quer se sentir em casa", de: "cadastro", opcional: true, pergunta: "Como ele quer se sentir ao chegar em casa?" },
  { id: "moradores", etapa: "visita", nome: "Quem mora na casa", de: "cadastro", pergunta: "Quem mora na casa? Tem criança, idoso ou animal?" },
  { id: "ja_tem", etapa: "visita", nome: "O que já tem instalado", de: "cadastro", pergunta: "O que já tem instalado: Echo, câmera, interruptor, aplicativo?" },
  { id: "investimento", etapa: "visita", nome: "Quanto pretende investir", de: "cadastro", pergunta: "Ele falou quanto pretende investir?" },
  { id: "internet", etapa: "visita", nome: "Internet e Wi-Fi", de: "cadastro", pergunta: "Como é a internet da casa e onde fica o modem?" },
  { id: "quadro_rack", etapa: "visita", nome: "Quadro elétrico e rack", de: "cadastro", pergunta: "Onde ficam o quadro e o rack? Tem neutro nas caixas?" },
  { id: "acesso", etapa: "visita", nome: "Como entrar na obra", de: "cadastro", opcional: true, pergunta: "Como a equipe entra na obra (horário e quem abre)?" },

  { id: "documento", etapa: "proposta", nome: "CPF ou CNPJ", de: "coluna", pergunta: "Qual é o CPF ou CNPJ para o contrato?" },
  { id: "rg_ie", etapa: "proposta", nome: "RG ou inscrição estadual", de: "cadastro", opcional: true, pergunta: "Qual é o RG (ou a inscrição estadual)?" },
  { id: "nascimento", etapa: "proposta", nome: "Data de nascimento", de: "cadastro", so: "pf", opcional: true, pergunta: "Qual é a data de nascimento?" },
  { id: "representante", etapa: "proposta", nome: "Quem assina pela empresa", de: "cadastro", so: "pj", pergunta: "Quem assina pela empresa?" },
  { id: "endereco", etapa: "proposta", nome: "Endereço de cobrança", de: "cadastro", opcional: true, pergunta: "O endereço de cobrança é o mesmo da obra?" },
  { id: "orcamento", etapa: "proposta", nome: "Orçamento da VOICE", de: "auto", pergunta: "Posso montar o rascunho do orçamento?" },
  { id: "pedido", etapa: "proposta", nome: "Pedido fechado", de: "auto", pergunta: "Ele fechou? O pedido é gerado na tela do orçamento." },
  { id: "contrato", etapa: "proposta", nome: "Contrato assinado", de: "arquivo", tipos: ["Contrato"], pergunta: "O contrato já foi assinado? Mande o arquivo." },

  { id: "instalacao", etapa: "automacao", nome: "Pasta da casa", de: "auto", pergunta: "Posso abrir a pasta da instalação? Como a casa vai funcionar?" },
  { id: "equipamentos", etapa: "automacao", nome: "Equipamentos cadastrados", de: "auto", pergunta: "Quais equipamentos vão em cada ambiente?" },
  { id: "emails_voice", etapa: "automacao", nome: "E-mail da VOICE (conta da Alexa)", de: "cadastro", opcional: true, pergunta: "Posso criar o e-mail da VOICE para a conta da Alexa?" },
  { id: "conta_alexa", etapa: "automacao", nome: "Conta da Alexa anotada", de: "auto", pergunta: "Em qual e-mail está a conta da Alexa e onde a senha fica guardada?" },
  { id: "backup", etapa: "automacao", nome: "Backup da casa (Alexa e central)", de: "auto", pergunta: "Posso fazer o backup da casa agora (Alexa e Home Assistant ou Smart Life)?" },

  { id: "aceite", etapa: "entrega", nome: "Aceite do cliente", de: "auto", pergunta: "O cliente já aceitou a entrega?" },
  { id: "suporte", etapa: "entrega", nome: "Contrato de suporte", de: "auto", opcional: true, pergunta: "Ele vai ter contrato de suporte?" },
  { id: "autoriza_imagem", etapa: "entrega", nome: "Autoriza usar fotos da obra", de: "cadastro", pergunta: "Ele autoriza usar fotos da obra?" },
];
const ITEM = new Map(ITENS_CADASTRO.map((i) => [i.id, i]));

const txt = (v, max) => String(v ?? "").trim().slice(0, max);
const sem = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().trim();
const DATA_RE = /^\d{4}-\d{2}-\d{2}$/;
const dataValida = (d) => DATA_RE.test(d) && !Number.isNaN(Date.parse(`${d}T12:00:00Z`)) && new Date(`${d}T12:00:00Z`).toISOString().slice(0, 10) === d;
const numero = (v) => numeroDigitado(String(v ?? "").replace(/[^\d,.]/g, ""));

/** So os campos enviados. Vazio ou null apaga o campo. Devolve { dados, erros }. */
export function normalizarCadastro(e = {}) {
  const dados = {}, erros = [];
  for (const [k, v] of Object.entries(e ?? {})) {
    if (k === "pessoas") {
      if (!Array.isArray(v)) { erros.push("pessoas precisa ser uma lista."); continue; }
      const l = v.slice(0, 30).map((p) => ({ papel: PAPEIS.some(([x]) => x === p?.papel) ? p.papel : "outro", nome: txt(p?.nome, 160), telefone: txt(p?.telefone, 40), email: txt(p?.email, 160).toLowerCase() })).filter((p) => p.nome || p.telefone || p.email);
      dados.pessoas = l.length ? l : null;
      continue;
    }
    const c = CAMPO.get(k);
    if (!c) { erros.push(`Campo desconhecido: ${k}.`); continue; }
    let s = txt(v, c[3]);
    if (!s) { dados[k] = null; continue; }
    if (c[2] === "data") { const br = s.match(/^(\d{2})\/(\d{2})\/(\d{4})$/); if (br) s = `${br[3]}-${br[2]}-${br[1]}`; if (!dataValida(s)) { erros.push(`${c[1]}: data inválida.`); continue; } }
    if (c[2] === "numero") { s = numero(s); if (!s || !(Number(s) > 0)) { erros.push(`${c[1]}: use só o número.`); continue; } }
    if (c[2] === "simnao") { s = ["sim", "s", "true"].includes(sem(s)) ? "sim" : ["nao", "n", "false"].includes(sem(s)) ? "nao" : ""; if (!s) { erros.push(`${c[1]}: responda sim ou não.`); continue; } }
    if (k === "emails_voice") { const l = emailsDoTexto(s); if (!l.length) { erros.push(`${c[1]}: escreva o endereço completo.`); continue; } s = l.join(", ").slice(0, c[3]); }
    if (k === "cep") { const d = s.replace(/\D/g, ""); if (d.length !== 8) { erros.push("CEP: são 8 números."); continue; } s = `${d.slice(0, 5)}-${d.slice(5)}`; }
    dados[k] = s;
  }
  return { dados, erros };
}
/** Itens que nao se aplicam a este cliente: { id: true } marca, { id: false } volta a pedir. */
export function normalizarDispensados(e = {}, { hoje, por }) {
  return Object.fromEntries(Object.entries(e ?? {}).filter(([id]) => ITEM.has(id)).map(([id, v]) => [id, v ? { em: hoje, por: txt(por, 80) } : null]));
}
/** Junta pessoas pelo papel e nome: atualiza quem ja existe, inclui quem e novo. */
export function juntarPessoas(atuais, novas) {
  const l = (atuais ?? []).map((p) => ({ ...p }));
  for (const n of novas ?? []) {
    const papel = PAPEIS.find(([k, r]) => k === n?.papel || sem(r) === sem(n?.papel))?.[0] ?? "outro";
    const mesmoPapel = l.filter((x) => x.papel === papel);
    let p = mesmoPapel.find((x) => n.nome && sem(x.nome) === sem(n.nome)) ?? mesmoPapel.find((x) => !n.nome || !x.nome);
    if (!p) { p = { papel, nome: "", telefone: "", email: "" }; l.push(p); }
    for (const k of ["nome", "telefone", "email"]) if (txt(n[k], 160)) p[k] = txt(n[k], 160);
  }
  return l;
}

/** Detalhe do arquivo (orcamento de terceiros: empresa, valor, data e o que incluia). */
export function normalizarDetalhe(e = {}, base = {}) {
  const r = { ...base };
  for (const [k, max] of [["empresa", 160], ["escopo", 2000], ["observacao", 500]]) if (e?.[k] !== undefined) r[k] = txt(e[k], max);
  if (e?.data !== undefined) { const br = String(e.data ?? "").match(/^(\d{2})\/(\d{2})\/(\d{4})$/), d = br ? `${br[3]}-${br[2]}-${br[1]}` : txt(e.data, 10); r.data = dataValida(d) ? d : ""; }
  if (e?.valor !== undefined) { const n = Number(typeof e.valor === "number" ? e.valor : numero(e.valor)); r.valor = n > 0 && n < 1e10 ? Math.round(n * 100) / 100 : null; }
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v !== "" && v !== null && v !== undefined));
}

const brl = (n) => Number(n).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
/** Orcamento da VOICE que vale para comparar: o aceito, senao o enviado, senao o rascunho mais novo. */
export function compararTerceiros(arquivos = [], orcamentos = []) {
  const nosso = ["aceito", "enviado", "rascunho"].map((e) => orcamentos.find((o) => o.estado === e && Number(o.valor_total) > 0)).find(Boolean);
  return arquivos.filter((a) => a.tipo === TERCEIROS && !a.arquivado && a.detalhe?.valor).map((a) => {
    const v = Number(a.detalhe.valor), n = nosso ? Number(nosso.valor_total) : null, dif = n ? Math.round(((n - v) / v) * 100) : null;
    return { empresa: a.detalhe.empresa || a.nome, valor: v, nosso: n, nosso_numero: nosso?.numero ?? null, diferenca_pct: dif,
      texto: `${a.detalhe.empresa || "Outra empresa"}: ${brl(v)}${n ? ` · VOICE: ${brl(n)} (${dif === 0 ? "mesmo valor" : `${Math.abs(dif)}% ${dif > 0 ? "acima" : "abaixo"}`})` : ""}` };
  });
}

/** O checklist inteiro. instalacoes = [{codigo, etapa, equipamentos, conta_alexa, backup: {estado, faltas}, usa_alexa}]. */
export function checklistDoCliente({ cliente = {}, cadastro = null, arquivos = [], orcamentos = [], pedidos = [], instalacoes = [], contratos = null }) {
  const cad = cadastro ?? cliente.cadastro ?? {}, disp = cad.dispensados ?? {}, vivos = arquivos.filter((a) => !a.arquivado), pessoas = cad.pessoas ?? [];
  const casa = instalacoes.filter((k) => k.usa_alexa), n = (q, um, varios) => `${q} ${q === 1 ? um : varios}`;
  const autos = {
    orcamento: () => orcamentos.length ? n(orcamentos.length, "orçamento", "orçamentos") : null,
    pedido: () => pedidos.length ? pedidos.map((p) => p.numero).join(", ") : null,
    instalacao: () => instalacoes.length ? instalacoes.map((k) => k.codigo).join(", ") : null,
    equipamentos: () => instalacoes.length && instalacoes.every((k) => k.equipamentos) ? n(instalacoes.reduce((t, k) => t + k.equipamentos, 0), "equipamento", "equipamentos") : null,
    conta_alexa: () => casa.length && casa.every((k) => k.conta_alexa) ? casa.map((k) => k.conta_alexa).join(", ") : null,
    backup: () => instalacoes.length && instalacoes.every((k) => k.backup?.estado === "completo") ? "Completo" : null,
    aceite: () => instalacoes.length && instalacoes.every((k) => k.etapa === "Aceita") ? "Aceito" : null,
    suporte: () => contratos?.some((c) => c.estado === "ativo") ? "Ativo" : null,
  };
  const avisos = { backup: () => instalacoes.filter((k) => k.backup?.estado === "incompleto").map((k) => `${k.codigo}: falta ${k.backup.faltas.slice(0, 2).join("; ")}${k.backup.faltas.length > 2 ? ` e mais ${k.backup.faltas.length - 2}` : ""}`).join(" · ") };
  const valor = (i) => {
    if (i.id === "email" && ehEmailDaVoice(cliente.email)) return null; // o endereco da VOICE nao e o e-mail da pessoa
    if (i.de === "coluna") return i.lista ? (cliente[i.id] ? rotulo(i.lista, cliente[i.id]) : null) : cliente[i.id] || null;
    if (i.de === "cadastro") { const v = cad[i.id], t = CAMPO.get(i.id)[2]; return !v ? null : t === "data" ? v.split("-").reverse().join("/") : t === "simnao" ? (v === "sim" ? "Sim" : "Não") : v; }
    if (i.de === "pessoa") { const l = pessoas.filter((p) => p.papel === i.papel); return l.length ? l.map((p) => [p.nome, p.telefone, p.email].filter(Boolean).join(" · ")).join("; ") : (i.coluna && cliente[i.coluna]) || null; }
    if (i.de === "arquivo") { const l = vivos.filter((a) => i.tipos.includes(a.tipo)); return l.length ? l.map((a) => a.nome).join(", ") : null; }
    return autos[i.id]?.() ?? null;
  };
  const semAlexa = instalacoes.length > 0 && !casa.length;
  const itens = ITENS_CADASTRO.filter((i) => (!i.so || i.so === (cliente.tipo === "pj" ? "pj" : "pf")) && !(i.id === "conta_alexa" && semAlexa)).map((i) => {
    const v = valor(i);
    return { id: i.id, etapa: i.etapa, nome: i.nome, de: i.de, opcional: Boolean(i.opcional), pergunta: i.pergunta, valor: v, aviso: v ? "" : avisos[i.id]?.() ?? "", estado: v ? "ok" : disp[i.id] ? "dispensado" : "falta" };
  });
  const entregue = instalacoes.length > 0 && instalacoes.every((k) => ["Instalada", "Aceita"].includes(k.etapa));
  const atual = entregue ? 4 : instalacoes.length || pedidos.length ? 3 : orcamentos.length ? 2 : vivos.length || Object.keys(cad).some((k) => k !== "dispensados") || cliente.endereco_obra ? 1 : 0;
  const ordem = ETAPAS_CADASTRO.map(([id]) => id);
  const falta = itens.filter((i) => i.estado === "falta" && !i.opcional);
  const conta = (l) => ({ feitos: l.filter((i) => i.estado !== "falta" && !(i.opcional && i.estado !== "ok")).length, total: l.filter((i) => !i.opcional || i.estado === "ok").length });
  return {
    etapas: ETAPAS_CADASTRO.map(([id, nome], k) => ({ id, nome, atual: k === atual, itens: itens.filter((i) => i.etapa === id), ...conta(itens.filter((i) => i.etapa === id)) })),
    etapa_atual: ETAPAS_CADASTRO[atual][1], ...conta(itens),
    falta_agora: falta.filter((i) => ordem.indexOf(i.etapa) <= atual), falta_depois: falta.filter((i) => ordem.indexOf(i.etapa) > atual),
  };
}
export const itemDoCadastro = (id) => ITEM.get(id) ?? null;
export const campoDoCadastro = (id) => CAMPO.get(id) ?? null;

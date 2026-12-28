// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/contas_email.js - nao editar a mao.
// E-MAIL DA VOICE DE CADA CLIENTE (28/12/2026, pedido do Fernando): o endereco @voiceambientesinteligentes.com usado na conta
// da Alexa/Amazon da casa. Regra dele: criar SEM perguntar; achar o cliente (ou cadastrar so com o que foi dito); endereco =
// predio ou nome + numero do apartamento, minusculo, sem espaco nem acento, mantendo o numero; nunca o de outro cliente.
// Nao existe caixa para criar: o dominio inteiro cai no Gmail da VOICE (catch-all). Por isso a "caixa so dos clientes" e uma
// busca do Gmail separada por endereco. Sem E/S: usado pela tela, pela API (copia em _shared/dominio) e pelo MCP.

export const DOMINIO_EMAIL_VOICE = "voiceambientesinteligentes.com";
export const CADASTRO_AMAZON = "https://www.amazon.com.br/ap/register";
/** Enderecos da propria VOICE: nunca viram conta de cliente nem aparecem na caixa dos clientes. */
export const RESERVADOS = new Set(["tecnologia", "voice", "contato", "contatos", "admin", "administrador", "administrativo", "postmaster", "hostmaster", "webmaster", "abuse", "root", "noreply", "no-reply", "naoresponda",
  "teste", "testes", "financeiro", "fiscal", "nfe", "nf", "vendas", "comercial", "compras", "suporte", "sac", "atendimento", "marketing", "rh", "info", "email", "alexa", "amazon", "veos", "crm"]);

const plano = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const SOLTAS = new Set("ap apt apto apartamento unidade un edificio edif ed predio cond condominio residencial res torre bloco bl casa sala lote quadra numero nr no na nos nas de da do das dos e a o as os em com para dr dra sr sra srta dona seu".split(" "));
// primeira palavra que nao identifica ninguem: usa o nome inteiro ("Loja Bella" -> lojabella)
const GENERICAS = new Set("loja clinica escritorio restaurante hotel pousada bar cafe academia studio estudio empresa grupo construtora incorporadora arquitetura instituto igreja escola consultorio farmacia mercado padaria salao familia cliente cobertura chacara sitio fazenda".split(" "));
/** Palavras parecidas ao ouvido contam como iguais (o pedido chega por audio): Thiago/Tiago, Luiz/Luis, Azul/Asul. */
const som = (p) => p.replace(/ph/g, "f").replace(/th/g, "t").replace(/ck|k|q/g, "c").replace(/y/g, "i").replace(/z/g, "s").replace(/w/g, "v").replace(/h/g, "").replace(/([a-z])\1+/g, "$1");

function partes(texto) {
  const t = plano(texto).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean);
  const numeros = t.filter((p) => /\d/.test(p)), letras = t.filter((p) => !/\d/.test(p)), uteis = letras.filter((p) => !SOLTAS.has(p));
  return { palavras: uteis.length ? uteis : letras, uteis, numeros, texto: t.join(" ") };
}

export const ehEmailDaVoice = (e) => plano(e).trim().endsWith(`@${DOMINIO_EMAIL_VOICE}`);
/** Todos os e-mails escritos num texto, sem repetir. */
export const emailsDoTexto = (t) => [...new Set((plano(t).match(/[a-z0-9][a-z0-9._%+-]*@[a-z0-9-]+(?:\.[a-z0-9-]+)+/g) ?? []).map((e) => e.replace(/\.+$/, "")))];
/** Enderecos de cliente que aparecem no "Para" (sem os da propria VOICE e sem os de teste). */
export const enderecosDeCliente = (para) => emailsDoTexto(para).filter((e) => ehEmailDaVoice(e) && !RESERVADOS.has(e.split("@")[0]) && !/^testes?[._-]/.test(e));

/** O endereco que a pessoa pediu ("costaazul1201" ou completo), conferido. */
export function enderecoPedido(v) {
  const s = plano(v).trim();
  if (!s) return null;
  const [usuario, dominio] = s.split("@");
  if (dominio && dominio !== DOMINIO_EMAIL_VOICE) throw new Error(`o endereço precisa terminar em @${DOMINIO_EMAIL_VOICE}`);
  if (!/^[a-z0-9](?:[a-z0-9._-]{0,38}[a-z0-9])?$/.test(usuario) || /\.\./.test(usuario)) throw new Error("endereço inválido: use só letras, números e ponto, sem espaço");
  if (RESERVADOS.has(usuario)) throw new Error(`${usuario}@${DOMINIO_EMAIL_VOICE} é um endereço da própria VOICE: escolha outro`);
  return `${usuario}@${DOMINIO_EMAIL_VOICE}`;
}

/**
 * Endereco do cliente. Com numero (no imovel ou no nome): predio + numero ("Edifício Costa Azul ap 1201" -> costaazul1201).
 * Sem numero: primeiro nome; se ja for de outro cliente, nome.sobrenome; depois nome2, nome3...
 */
export function enderecoPara({ nome, imovel } = {}, usados = []) {
  const uso = new Set([...usados].map((e) => plano(e).trim())), livre = (u) => u && u.length <= 40 && !RESERVADOS.has(u) && !uso.has(`${u}@${DOMINIO_EMAIL_VOICE}`);
  const casa = partes(imovel), quem = partes(nome), junto = (l) => { let s = ""; for (const p of l) { if (s && (s + p).length > 28) break; s += p; } return s.slice(0, 28); };
  if (!casa.texto && !quem.texto) throw new Error("diga o nome do cliente ou o prédio e o número");
  let opcoes;
  const numero = casa.numeros.length ? casa.numeros : quem.numeros;
  if (numero.length) {
    const nomes = casa.numeros.length && casa.uteis.length ? casa.uteis : quem.palavras.length ? quem.palavras : casa.palavras;
    const base = `${junto(nomes) || "casa"}${numero.join("").slice(0, 10)}`;
    opcoes = [base, ...Array.from({ length: 40 }, (_, k) => `${base}.${k + 2}`)];
  } else {
    const p = quem.palavras.length ? quem.palavras : casa.palavras, primeiro = p[0], ultimo = p[p.length - 1];
    const inteiro = junto(p), generico = GENERICAS.has(primeiro) || primeiro.length < 3 || !quem.palavras.length;
    opcoes = [...(generico ? [inteiro] : [primeiro, p.length > 1 ? `${primeiro}.${ultimo}`.slice(0, 40) : null, inteiro]), ...Array.from({ length: 60 }, (_, k) => `${generico ? inteiro : primeiro}${k + 2}`)];
  }
  const u = opcoes.find(livre);
  if (!u) throw new Error("não achei um endereço livre para esse nome: diga qual endereço usar");
  return `${u}@${DOMINIO_EMAIL_VOICE}`;
}

const digitos = (v) => String(v ?? "").replace(/\D/g, "");
const igualdade = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
const contem = (a, b) => a.length > 0 && a.every((x) => b.includes(x));

/**
 * O cliente ja existe? iguais = mesmo nome ou CPF/CNPJ; parecidos = na duvida, perguntar (nome quase igual, mesmo contato, mesma obra);
 * vizinhos = mesmo nome sem o numero (so avisa). Numero de apartamento diferente nunca e o mesmo cliente.
 * clientes = [{id, codigo, nome, telefone, email, documento, cidade, endereco_obra}].
 */
export function acharNoCadastro({ nome, imovel, telefone, email, documento } = {}, clientes = []) {
  const quem = partes(nome), casa = partes(imovel), alvo = quem.texto ? quem : casa, fone = digitos(telefone).slice(-8), mail = plano(email).trim(), doc = digitos(documento);
  const sons = (p) => [...new Set(p.palavras.map(som))], a = sons(alvo), numeros = [...new Set([...alvo.numeros])];
  const iguais = [], parecidos = [], vizinhos = [];
  for (const c of clientes) {
    const n = partes(c.nome), b = sons(n), onde = partes(c.endereco_obra), motivo = (m) => parecidos.push({ ...c, motivo: m });
    if ((alvo.texto && n.texto === alvo.texto) || (doc.length >= 11 && digitos(c.documento) === doc)) { iguais.push(c); continue; }
    if (alvo.texto && igualdade(a, b) && igualdade(numeros, n.numeros)) { motivo("o nome é quase igual"); continue; }
    if ((fone.length === 8 && digitos(c.telefone).slice(-8) === fone) || (mail && !ehEmailDaVoice(mail) && plano(c.email).trim() === mail)) { motivo("o contato é o mesmo"); continue; }
    // o predio e o numero pedidos sao o endereco da obra de alguem que ja esta no cadastro
    const lugar = casa.numeros.length && casa.uteis.length ? casa : alvo.numeros.length && alvo.uteis.length ? alvo : null;
    if (lugar && onde.numeros.length && contem(lugar.numeros, onde.numeros) && contem([...new Set(lugar.palavras.map(som))], onde.palavras.map(som))) { motivo("a obra é nesse endereço"); continue; }
    if (!a.length || !b.length) continue;
    if (numeros.length && n.numeros.length) {
      if (igualdade(numeros, n.numeros) && numeros.some((x) => x.length >= 3) && a.some((p) => p.length >= 4 && b.includes(p))) motivo("mesmo número e nome parecido");
      continue;
    }
    if (numeros.length || n.numeros.length) { if (igualdade(a, b)) vizinhos.push(c); continue; }
    const [menor, maior] = a.length <= b.length ? [a, b] : [b, a];
    if (contem(menor, maior) && menor.some((p) => p.length >= 3)) motivo("o nome está contido no outro");
  }
  return { iguais, parecidos: parecidos.slice(0, 6), vizinhos: vizinhos.slice(0, 3) };
}

/** Enderecos da VOICE que ja sao deste cliente (campo proprio e, nos cadastros antigos, o e-mail principal). */
export const enderecosDoCliente = (c = {}) => [...new Set([...emailsDoTexto(c.emails_voice ?? c.cadastro?.emails_voice), ...(ehEmailDaVoice(c.email) ? [plano(c.email).trim()] : [])])];

/** O que ainda falta no cadastro basico de quem acabou de entrar. */
export function faltaNoCadastro(c = {}, { provisorio = false } = {}) {
  return [provisorio && "o nome do dono", !c.telefone && "o telefone", (!c.email || ehEmailDaVoice(c.email)) && "o e-mail pessoal", !c.cidade && "a cidade"].filter(Boolean);
}

// ---------------------------------------------------------------- a caixa dos clientes (Gmail)
const NOSSAS = ["tecnologia", "voice", "contato"];
/** Busca do Gmail com o que chegou para os enderecos dos clientes. enderecos = so estes; antes = segundos (pagina mais antiga). */
export function buscaDaCaixa({ dias = 30, texto = "", enderecos = [], antes = null } = {}) {
  const d = Math.min(365, Math.max(1, Math.round(Number(dias)) || 30)), livre = String(texto ?? "").replace(/["(){}]/g, " ").replace(/\s+/g, " ").trim().slice(0, 80);
  const para = enderecos.length ? `{${enderecos.slice(0, 15).map((e) => `to:${e}`).join(" ")}}` : `to:${DOMINIO_EMAIL_VOICE} ${NOSSAS.map((u) => `-to:${u}@${DOMINIO_EMAIL_VOICE}`).join(" ")}`;
  return [para, `newer_than:${d}d`, antes ? `before:${Math.floor(Number(antes))}` : "", livre ? `"${livre}"` : ""].filter(Boolean).join(" ");
}

// ---------------------------------------------------------------- o endereco esta recebendo?
/** O Gmail esconde a copia do que ele manda para si mesmo: testar do Gmail da VOICE parece "nao chegou" (aconteceu em 28/12/2026). */
export const DICA_NAO_CHEGOU = "Não chegou nada para esse endereço no período. Se o teste saiu do próprio Gmail da VOICE, ele esconde a cópia do que manda para si mesmo: confira com veos_testar_email_cliente, que manda por fora e espera chegar.";
export const assuntoDoTeste = (numero) => `Teste VEOS ${numero}`;
export const ehTesteDeChegada = (assunto) => /^(?:(?:re|fwd?|enc): )*teste veos \d{6}\b/i.test(String(assunto ?? "").trim());

// ---------------------------------------------------------------- contas da Alexa que ja existiam (ex.: voice.costaazul1201@gmail.com)
const GERAIS = new Set("tower towers residence residences residencial residencia edificio avenida alameda travessa rodovia centro praia home house park garden gardens torre club beach empreendimentos construtora arquitetura loja sala casa apto apartamento cobertura voice alexa conta brasil atlantica".split(" "));
/**
 * O nome do cliente vem emendado no endereco ("voice.estudiolinha" e ESTUDIO LINHA)? Compara palavra por palavra, do comeco:
 * inteiro = o nome todo; comeco = as duas primeiras palavras ou mais; parte = so um dos nomes (o sobrenome tambem), ou o cadastro
 * tem menos nome que o endereco. "parte" nunca decide: vira pergunta.
 */
function nomeEmendado(chave, nome) {
  const palavras = plano(nome).replace(/[^a-z0-9]+/g, " ").trim().split(" ").filter(Boolean), uteis = palavras.filter((p) => !SOLTAS.has(p));
  let melhor = null;
  for (const l of [palavras, uteis]) for (let i = 0, junto = ""; i < l.length; i++) {
    junto += l[i];
    if (som(junto) !== chave) continue;
    if (i === l.length - 1 && l.length > 1) return "inteiro";
    melhor = i >= 1 ? "comeco" : melhor ?? (l.length === 1 ? "inteiro" : "parte");
  }
  const todo = som(uteis.join(""));
  return melhor ?? ((todo.length >= 5 && chave.startsWith(todo)) || uteis.some((p) => !GERAIS.has(p) && som(p) === chave) ? "parte" : null);
}
/**
 * De quem e cada conta que ja existia? contas = [{email, cliente?, imovel?, cliente_id?}]; clientes = [{id, codigo, nome, endereco_obra, emails_voice}].
 * certa = um cliente so, com o numero do apartamento E o nome do predio, o nome dito ou o nome emendado no endereco (inteiro, ou
 * as duas primeiras palavras); o resto volta para a pessoa escolher.
 * Devolve [{email, situacao: "certa"|"ja_esta"|"duvida"|"sem_cliente"|"invalida", cliente?, opcoes?}].
 */
export function casarContas(contas = [], clientes = []) {
  const donos = new Map(clientes.flatMap((c) => enderecosDoCliente(c).map((e) => [e, c]))), vistos = new Set(), de = (c, motivo) => ({ cliente_id: c.id, nome: c.nome, ...(motivo ? { motivo } : {}) });
  const fichas = clientes.map((c) => { const p = partes(`${c.nome} ${c.endereco_obra ?? ""}`); return { c, numeros: p.numeros.flatMap((n) => n.match(/\d+/g) ?? []), palavras: [...new Set(p.palavras.filter((w) => w.length >= 4 && !GERAIS.has(w)).map(som))] }; });
  const saida = [];
  for (const k of contas) {
    const email = emailsDoTexto(k?.email)[0];
    if (!email) { saida.push({ email: String(k?.email ?? "").slice(0, 80), situacao: "invalida" }); continue; }
    if (vistos.has(email)) continue;
    vistos.add(email);
    const dono = donos.get(email);
    if (dono) { saida.push({ email, situacao: "ja_esta", cliente: de(dono) }); continue; }
    if (k.cliente_id) {
      const c = clientes.find((x) => x.id === k.cliente_id || plano(x.codigo) === plano(k.cliente_id));
      saida.push(c ? { email, situacao: "certa", cliente: de(c) } : { email, situacao: "sem_cliente" });
      continue;
    }
    // 1. pelo nome que a pessoa deu
    const nome = String(k.cliente ?? "").trim(), achou = nome ? acharNoCadastro({ nome, imovel: k.imovel }, clientes) : { iguais: [], parecidos: [] };
    if (achou.iguais.length === 1) { saida.push({ email, situacao: "certa", cliente: de(achou.iguais[0]) }); continue; }
    // 2. pelo predio e pelo apartamento, no que foi dito ou no proprio endereco
    const lido = partes(`${k.imovel ?? ""} ${email.split("@")[0].replace(/^voice/, "").replace(/(\d+)/g, " $1 ")}`), letras = som(lido.palavras.join("")), numeros = lido.numeros.filter((n) => n.length >= 2);
    const doPredio = fichas.filter((f) => f.palavras.some((w) => letras.includes(w))), casa = doPredio.filter((f) => numeros.some((n) => f.numeros.includes(n)));
    if (casa.length === 1 && !achou.parecidos.length) { saida.push({ email, situacao: "certa", cliente: de(casa[0].c, "mesmo prédio e número") }); continue; }
    // 3. pelo nome emendado no endereco, quando ele nao traz apartamento
    const usuario = plano(email.split("@")[0]).replace(/^voice/, "").replace(/[^a-z0-9]/g, ""), chaves = numeros.length ? [] : [...new Set([som(usuario), letras])].filter((c) => c.length >= 5);
    const porNome = (tipo) => clientes.filter((c) => chaves.some((ch) => nomeEmendado(ch, c.nome) === tipo)), [nome1, nome2, nome3] = ["inteiro", "comeco", "parte"].map(porNome);
    const doNome = nome1.length ? nome1 : nome2;
    if (doNome.length === 1 && !achou.iguais.length && !achou.parecidos.some((c) => c.id !== doNome[0].id)) { saida.push({ email, situacao: "certa", cliente: de(doNome[0], "o nome dele está no endereço") }); continue; }
    const opcoes = [...new Map([...achou.iguais, ...achou.parecidos, ...casa.map((f) => f.c), ...(doNome.length ? doNome : nome3).map((c) => ({ ...c, motivo: "o nome parece o do endereço" }))].map((c) => [c.id, de(c, c.motivo)])).values()].slice(0, 6);
    saida.push(opcoes.length ? { email, situacao: "duvida", opcoes } : { email, situacao: "sem_cliente", ...(doPredio.length ? { mesmo_predio: doPredio.slice(0, 4).map((f) => de(f.c)) } : {}) });
  }
  return saida;
}

const FALA_DE_CODIGO = /c[oó]digo|verifica|verify|verification|\bcode\b|\botp\b|\bpin\b|senha (?:de uso )?[uú]nic|uso [uú]nico|one[- ]time/i;
/** Codigo de verificacao de um e-mail (Amazon, Google...), ou null. Ano e telefone nao contam. */
export function codigoDoEmail(assunto, trecho) {
  const t = `${assunto ?? ""}\n${trecho ?? ""}`;
  if (!FALA_DE_CODIGO.test(t)) return null;
  const perto = t.match(/(?:c[oó]digo|code|otp|pin|senha)[^\d]{0,120}?(?<![\d-])(\d{6})(?![\d-])/i) ?? t.match(/(?<![\d.,/-])(\d{6})(?![\d.,/-])/) ?? t.match(/(?:c[oó]digo|code|otp|pin)[^\d]{0,60}?(?<![\d-])(\d{4,8})(?![\d-])/i);
  const c = perto?.[1] ?? null;
  return c && !(c.length === 4 && /^20[2-3]\d$/.test(c)) ? c : null;
}
export const MINUTOS_DO_CODIGO = 15;

/** Separa as conversas por endereco. contas = [{endereco, cliente: {id, nome} | null}]. Conta sem mensagem vai para o fim. */
export function caixasDosClientes(conversas = [], contas = [], { agora = Date.now() } = {}) {
  const dono = new Map(contas.map((c) => [c.endereco, c.cliente ?? null])), caixas = new Map();
  const abrir = (e) => { if (!caixas.has(e)) caixas.set(e, { endereco: e, cliente: dono.get(e) ?? null, nao_lidas: 0, ultima_em: null, codigo: null, mensagens: [] }); return caixas.get(e); };
  for (const c of conversas) for (const e of ehTesteDeChegada(c.assunto) ? [] : enderecosDeCliente(c.para)) {
    const k = abrir(e), em = c.ultima_em ?? null, codigo = codigoDoEmail(c.assunto, c.trecho);
    k.mensagens.push({ thread_id: c.thread_id, assunto: c.assunto || "(sem assunto)", de: c.de ?? "", em, nao_lida: Boolean(c.nao_lida), trecho: c.trecho ?? "", ...(codigo ? { codigo } : {}) });
    if (c.nao_lida) k.nao_lidas += 1;
    if (em && (!k.ultima_em || em > k.ultima_em)) k.ultima_em = em;
    if (codigo && em && (!k.codigo || em > k.codigo.em)) k.codigo = { valor: codigo, em, de: c.de ?? "", vale: agora - Date.parse(em) <= MINUTOS_DO_CODIGO * 60_000 };
  }
  for (const e of dono.keys()) abrir(e);
  return [...caixas.values()].map((k) => ({ ...k, mensagens: k.mensagens.sort((a, b) => String(b.em).localeCompare(String(a.em))) }))
    .sort((a, b) => String(b.ultima_em ?? "").localeCompare(String(a.ultima_em ?? "")) || a.endereco.localeCompare(b.endereco));
}

// NOTIFICACOES na funcao "api": caixa de saida (rascunhos; e-mail ENVIADO pela Brevo ou pelo Gmail da VOICE com
// confirmacao) e resumo do dia.
//   GET  /mensagens?estado=rascunho|enviada|descartada&origem=&registro=
//   POST /mensagens            {canal, destinatario?, assunto?, corpo, setor_id?, origem?, tipo?, registro_id?, cliente_id?,
//                               responder_a?, alvo?, produtos?, campanha_id?}   -> rascunho (o destino pode vir do cliente/registro;
//                               {{nome}}, {{titulo}}, {{responsavel}} etc.; produtos = ate 3 do catalogo [{codigo, titulo?, destaque?}]
//                               em cartoes com foto; campanha_id = campanha do Marketing a que a mensagem pertence)
//   POST /mensagens/:id/enviar {confirmacao?, via?}    -> envia o e-mail pela Brevo ou pelo Gmail (ponte), com as travas abaixo
//   POST /mensagens/:id/(enviada|descartada)   {motivo?}  -> confirmacao manual (enviado por fora) ou descarte
//   GET  /resumo               resumo do dia dos setores que o perfil acessa
// Travas do envio (decisao do Fernando de 10/11/2026: a IA pode enviar quando ele pedir, sempre com confirmacao):
// so e-mail; so rascunho; destinatario valido e fora da lista de bloqueio; limite diario (Gmail 80, Brevo 280;
// prospeccao 30 somando os dois); prospeccao para o mesmo endereco no maximo 1 vez em 30 dias; linha de "sair" na
// prospeccao; robos de teste so simulam. Toda mensagem para fora (nao so prospeccao) e conferida no preparo E no envio:
// custo, margem, preco de compra e "acima do custo" sao recusados; RT/comissao/reserva tecnica so a direcao envia
// (BIB-0105); mensagem ligada a campanha do Marketing so sai com o material aprovado pela direcao. Por onde sai (11/11/2026): o padrao escolhido em Integracoes; sem escolha,
// a Brevo; resposta a uma conversa do Gmail sai pelo Gmail (fica na mesma conversa).
// deno-lint-ignore-file no-explicit-any
import { HttpError, lerCorpo, type Membro, servico } from "../_shared/banco.ts";
import { acessiveis, podeVer } from "./setores.ts";
import { chavePublica, enviarPush } from "../_shared/push.ts";
import { CATALOGO } from "../_shared/setores/catalogo.ts";
import type { Setor } from "../_shared/setores/motor.ts";
import { tipoDoSetor, validarRegistro } from "../_shared/setores/registros.ts";
import { varrer } from "../_shared/setores/varredura.ts";
import { vigiarCadencias } from "../_shared/comercial_vigia.ts";
import { chamarPonte } from "../_shared/google.ts";
import { registrarAcao } from "../_shared/integracoes.ts";
import { comRodapeSaida, dominioDe, emailValido, limparTextoEmail, preencherModelo, primeiroNome, prometeAnexo, telefoneBR } from "../_shared/dominio/web_contatos.js";
import { escolherViaEmail, VIAS_EMAIL } from "../_shared/dominio/brevo.js";
import { montarEmail } from "../_shared/dominio/email_visual.js";
import { avisoRT, avisoVazamento, conferirMensagemExterna } from "../_shared/dominio/campanha.js";
import { enviarPelaBrevo, NOME_REMETENTE } from "../_shared/brevo.ts";
import { conferirProdutosDoEmail, produtosParaEmail } from "../_shared/vitrine.ts";
import { caminhosDeEnvio, enviadosHoje, LIMITE_BREVO_DIA, LIMITE_GMAIL_DIA, LIMITE_PROSPECCAO_DIA, limiteDoDia, viaDeEnvio } from "../_shared/envio_email.ts";
import { ehTeste, filtroAutor } from "../_shared/teste.ts";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const CHAVE_RE = /^[A-Za-z0-9-]{16,64}$/;
const TIPOS = ["avulsa", "prospeccao", "cobranca", "resposta", "proposta", "pos_venda", "interna"];
const TIPOS_PARCEIRO = ["arquiteto", "designer_interiores", "construtora", "incorporadora", "engenheiro", "outro"];
const ORIGEM_RE = /^(manual|ia:[0-9a-f-]{36}|mcp:[a-z0-9_-]{1,40}|(alerta|proposta|resumo|pedido|registro|cliente):[^\s]{1,110})$/;
const rpc = (fn: string, corpo: unknown) => servico(`/rest/v1/rpc/${fn}`, { method: "POST", body: JSON.stringify(corpo) });
const txt = (v: unknown, max: number) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const hojeSP = () => new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const SETORES = CATALOGO as unknown as Setor[];

/** Parceiro "prospectado" do Comercial para a empresa achada na web (ou o que ja existe com o mesmo e-mail). */
async function parceiroDoAlvo(eu: Membro, alvo: Record<string, unknown>, email: string, chave: string) {
  const [ja] = await servico(`/rest/v1/registros?setor_id=eq.vendas&tipo=eq.parceiro&dados->>email=eq.${encodeURIComponent(email)}${await filtroAutor(eu)}&select=id,titulo,estado,dados&limit=1`);
  if (ja) return { ...ja, novo: false };
  const s = SETORES.find((x) => x.id === "vendas")!;
  const escritorio = txt(alvo.nome, 180) ?? dominioDe(`https://${email.split("@")[1]}`) ?? "Empresa";
  const tel = telefoneBR(alvo.telefone);
  const dados: Record<string, unknown> = {
    tipo_parceiro: TIPOS_PARCEIRO.includes(String(alvo.tipo_parceiro)) ? alvo.tipo_parceiro : "arquiteto",
    escritorio, contato: txt(alvo.contato, 120) ?? "a descobrir", email, nivel: "B", ultimo_contato: hojeSP(),
    ...(tel ? { telefone: tel.exibir } : {}),
  };
  const campos = validarRegistro(s, tipoDoSetor(s, "parceiro"), { titulo: `${escritorio} (prospecção)`.slice(0, 200), dados }, null);
  const reg = await rpc("salvar_registro", { p: { chave: `${chave}:parceiro`, usuario_id: eu.user_id, modo: "criar", registro_id: null, setor: "vendas", tipo: "parceiro", campos } });
  await varrer(SETORES, ["vendas"], `registro:${eu.email}`).catch((e) => console.error("varredura (parceiro da IA)", e));
  await vigiarCadencias(Date.now(), reg.id).catch((e) => console.error("cadencia (parceiro da IA)", e));
  return { id: reg.id, titulo: campos.titulo, estado: "prospectado", dados, novo: true };
}

/** Frases de destaque dos produtos do e-mail (tambem passam pela trava de custo). */
const destaquesDe = (produtos: unknown) => (Array.isArray(produtos) ? produtos.map((p: any) => String(p?.destaque ?? "")).join("\n") : "");

/**
 * Trava de material externo (custo/margem e RT). Destino que e e-mail de um membro da VOICE conta como interno (ex.: o
 * dossie de passagem ou o pacote de fechamento mandado ao gmail do diretor): so consulta os membros quando ha achado.
 */
async function travaExterna(eu: Membro, tipo: string, destino: string | null, textos: unknown[]) {
  const t = conferirMensagemExterna({ tipo, destinatario: destino, textos }, { emails: [eu.email] });
  if ((!t.custo.length && !t.rt.length) || !destino || !String(destino).includes("@")) return t;
  const membros = await servico("/rest/v1/membros?ativo=is.true&email=not.is.null&select=email").catch(() => []);
  return conferirMensagemExterna({ tipo, destinatario: destino, textos }, { emails: [eu.email, ...membros.map((x: { email: string }) => x.email)] });
}

/** Campanha do Marketing informada no preparo (campanha_id); null se nao veio. */
async function campanhaDaMensagem(eu: Membro, id: unknown) {
  if (id === undefined || id === null || id === "") return null;
  if (!UUID_RE.test(String(id))) throw new HttpError(400, "campanha_id inválido");
  const [c] = await servico(`/rest/v1/registros?id=eq.${id}&setor_id=eq.marketing&tipo=eq.campanha${await filtroAutor(eu)}&select=id,titulo,estado,dados`);
  if (!c) throw new HttpError(404, "campanha não encontrada no Marketing");
  return c;
}

/**
 * Campanha a que o envio pertence: a da propria mensagem (campanha_id) ou a do parceiro de destino (dados.campanha_id,
 * gravada pelo "Adicionar a campanha" da Prospeccao), achado pelo registro_id ou pela origem da cadencia.
 */
async function campanhaDoEnvio(m: any) {
  let id: string | null = m.campanha_id ?? null;
  if (!id) {
    const reg = m.registro_id ?? /^cadencia:([0-9a-f-]{36}):/.exec(String(m.origem ?? ""))?.[1] ?? null;
    if (reg && UUID_RE.test(reg)) {
      const [r] = await servico(`/rest/v1/registros?id=eq.${reg}&select=dados`);
      const c = r?.dados?.campanha_id;
      if (typeof c === "string" && UUID_RE.test(c)) id = c;
    }
  }
  if (!id) return null;
  const [c] = await servico(`/rest/v1/registros?id=eq.${id}&setor_id=eq.marketing&tipo=eq.campanha&select=id,titulo,estado,dados`);
  return c ?? null;
}

export async function rotearNotificacoes(req: Request, partes: string[], eu: Membro) {
  const [raiz, id, acao] = partes;
  const post = req.method === "POST";
  const corpo = post ? ((await lerCorpo(req)) ?? {}) : {};
  const chave = req.headers.get("Idempotency-Key") ?? "";
  if (post && !CHAVE_RE.test(chave)) throw new HttpError(400, "Idempotency-Key obrigatorio");
  const setores = acessiveis(eu);
  // direcao ve tudo; os demais, as mensagens dos setores que acessam e as que criaram
  const visivel = eu.papel === "direcao" ? "" : `&or=(setor_id.in.(${setores.join(",")}),criado_por.eq.${eu.user_id})`;

  // ---- aviso com o navegador fechado (Web Push)
  if (raiz === "push" && id === "chave" && !post) return { chave: chavePublica() };
  if (raiz === "push" && id === "inscrever" && post) {
    const endpoint = txt(corpo.endpoint, 1000), keys = (corpo.keys ?? {}) as Record<string, unknown>;
    const p256dh = txt(keys.p256dh, 200), auth = txt(keys.auth, 100);
    if (!endpoint || !endpoint.startsWith("https://") || !p256dh || !auth) throw new HttpError(400, "inscrição de aviso inválida");
    await servico("/rest/v1/push_inscricoes?on_conflict=endpoint", { method: "POST", headers: { Prefer: "resolution=merge-duplicates" },
      body: JSON.stringify({ user_id: eu.user_id, endpoint, p256dh, auth, agente: (req.headers.get("User-Agent") ?? "").slice(0, 200) || null, falhas: 0 }) });
    return { ok: true };
  }
  if (raiz === "push" && id === "cancelar" && post) {
    const endpoint = txt(corpo.endpoint, 1000);
    if (!endpoint) throw new HttpError(400, "informe o aparelho");
    await servico(`/rest/v1/push_inscricoes?user_id=eq.${eu.user_id}&endpoint=eq.${encodeURIComponent(endpoint)}`, { method: "DELETE" });
    return { ok: true };
  }
  if (raiz === "push" && id === "testar" && post) {
    const minhas = await servico(`/rest/v1/push_inscricoes?user_id=eq.${eu.user_id}&select=id,user_id,endpoint,p256dh,auth,falhas`);
    if (!minhas.length) throw new HttpError(400, "este aparelho não está inscrito nos avisos");
    const r: string[] = [];
    for (const i of minhas) r.push(await enviarPush(i, { titulo: "VEOS · teste", corpo: "Se você viu este aviso com o VEOS fechado, está funcionando.", href: "#/hoje", tag: "teste" }));
    return { aparelhos: minhas.length, resultados: r };
  }
  if (raiz === "resumo" && !post) {
    return { resumos: await Promise.all(setores.map((s) => rpc("resumo_setor", { p_setor: s }))) };
  }
  if (raiz === "mensagens" && !post && !id) {
    const q = new URL(req.url).searchParams;
    const est = ["rascunho", "enviada", "descartada"].includes(q.get("estado") ?? "") ? q.get("estado") : "rascunho";
    const origem = /^[a-z]{2,10}:[A-Za-z0-9:_-]{1,110}$/.test(q.get("origem") ?? "") ? `&origem=eq.${encodeURIComponent(q.get("origem")!)}` : "";
    const registro = UUID_RE.test(q.get("registro") ?? "") ? `&registro_id=eq.${q.get("registro")}` : "";
    // rascunhos dos robos de teste nao aparecem para quem usa de verdade (e vice-versa): ninguem envia um deles por engano
    const autor = await filtroAutor(eu);
    const [mensagens, membros] = await Promise.all([
      servico(`/rest/v1/mensagens_saida?estado=eq.${est}${origem}${registro}${visivel}${autor}&select=*&order=criado_em.desc&limit=300`),
      servico("/rest/v1/membros?select=user_id,nome"),
    ]);
    const nome = new Map(membros.map((m: { user_id: string; nome: string }) => [m.user_id, m.nome]));
    return { mensagens: mensagens.map((m: Record<string, string>) => ({ ...m, chave: undefined, autor: nome.get(m.criado_por) ?? "—", enviada_por_nome: m.enviada_por ? nome.get(m.enviada_por) ?? "—" : null })) };
  }

  // ---- preparar (rascunho)
  if (raiz === "mensagens" && post && !id) {
    const canal = String(corpo.canal);
    if (!["email", "whatsapp"].includes(canal)) throw new HttpError(400, "canal: email ou whatsapp");
    const tipo = TIPOS.includes(String(corpo.tipo ?? "")) ? String(corpo.tipo) : "avulsa";
    let texto = txt(corpo.corpo, canal === "email" ? 4700 : 5000);
    if (!texto) throw new HttpError(400, "escreva a mensagem");
    const setor = txt(corpo.setor_id, 20);
    if (setor && !podeVer(eu, setor)) throw new HttpError(403, "setor fora do seu acesso");
    const origem = txt(corpo.origem, 120) ?? "manual";
    if (!ORIGEM_RE.test(origem)) throw new HttpError(400, "origem inválida");
    // destino a partir do cliente ou do registro (a IA nao precisa ver o e-mail/telefone do cliente)
    let cliente: any = null, registro: any = null;
    if (corpo.cliente_id) {
      if (!UUID_RE.test(String(corpo.cliente_id))) throw new HttpError(400, "cliente_id inválido");
      [cliente] = await servico(`/rest/v1/clientes?id=eq.${corpo.cliente_id}&select=id,codigo,nome,contato_nome,email,telefone,aceita_contato`);
      if (!cliente) throw new HttpError(404, "cliente não encontrado");
    }
    if (corpo.registro_id) {
      if (!UUID_RE.test(String(corpo.registro_id))) throw new HttpError(400, "registro_id inválido");
      [registro] = await servico(`/rest/v1/registros?id=eq.${corpo.registro_id}&select=id,setor_id,tipo,titulo,dados`);
      if (!registro || !podeVer(eu, registro.setor_id)) throw new HttpError(404, "registro não encontrado");
    }
    const d = registro?.dados ?? {};
    let destino = txt(corpo.destinatario, 200)?.toLowerCase() ?? null;
    if (!destino) destino = canal === "email" ? (cliente?.email || d.email || null) : (cliente?.telefone || d.telefone || null);
    if (canal === "email" && destino && !emailValido(destino)) throw new HttpError(400, `e-mail do destinatário inválido: ${destino}`);
    if (canal === "email" && !destino && corpo.alvo) throw new HttpError(400, "informe o e-mail da empresa (para) — sem e-mail não dá para prospectar por e-mail");
    if (destino) {
      const contato = canal === "email" ? destino.toLowerCase() : String(destino).replace(/\D/g, "");
      const [b] = await servico(`/rest/v1/contatos_bloqueio?contato=eq.${encodeURIComponent(contato)}&select=contato,motivo`);
      if (b) throw new HttpError(409, `este contato está na lista de bloqueio${b.motivo ? ` (${String(b.motivo).slice(0, 140)})` : " (pediu para não receber mensagens)"}: nada foi preparado`);
    }
    if (tipo === "prospeccao" && cliente?.aceita_contato === false) throw new HttpError(409, "o cliente não aceita contato comercial (LGPD)");
    // CMO-04: mensagem para fora da VOICE (qualquer tipo, nao so prospeccao) nunca leva custo, margem ou preco de compra.
    // Conferido antes de qualquer cadastro (parceiro prospectado), para nada ficar pela metade. RT/comissao: so aviso aqui
    // (a direcao pode enviar); o envio por quem nao e a direcao e recusado.
    const trava = await travaExterna(eu, tipo, destino, [corpo.assunto, texto, destaquesDe(corpo.produtos)]);
    if (trava.custo.length) throw new HttpError(400, avisoVazamento(trava.custo));
    const avisos = trava.rt.length ? [avisoRT(trava.rt)] : [];
    // campanha do Marketing ligada a esta mensagem (opcional): sem o material aprovado pela direcao, o envio fica bloqueado
    const campanha = await campanhaDaMensagem(eu, corpo.campanha_id);
    if (campanha && !campanha.dados?.aprovacao_material) avisos.push(`O material da campanha ${campanha.titulo} ainda não foi aprovado pela direção: a mensagem fica na Caixa de saída e só sai depois da aprovação.`);
    // produtos do catalogo em destaque no e-mail (cartao com foto, nome e frase): conferidos antes de cadastrar qualquer coisa
    const produtos = canal === "email" ? await conferirProdutosDoEmail(corpo.produtos) : [];
    // prospeccao de empresa achada na web: cadastra (ou reaproveita) o parceiro prospectado
    let parceiro: any = null;
    if (canal === "email" && tipo === "prospeccao" && !registro && corpo.alvo && typeof corpo.alvo === "object" && destino) {
      if (!podeVer(eu, "vendas")) throw new HttpError(403, "prospecção é do Comercial");
      parceiro = await parceiroDoAlvo(eu, corpo.alvo as Record<string, unknown>, destino, `${eu.user_id}:${chave}`);
      registro = { id: parceiro.id, setor_id: "vendas", tipo: "parceiro", titulo: parceiro.titulo, dados: parceiro.dados };
    }
    const dd = registro?.dados ?? {};
    const nomePessoa = cliente?.contato_nome || cliente?.nome || dd.nome_contato || dd.contato || dd.cliente_nome || "";
    // {{titulo}} = titulo do registro (ex.: o nome do colaborador nos modelos de Pessoas); {{responsavel}} = quem prepara
    const vars = { nome: nomePessoa && !/a descobrir/i.test(nomePessoa) ? nomePessoa : "", primeiro_nome: primeiroNome(nomePessoa), empresa: dd.escritorio || dd.empresa || (corpo.alvo as any)?.nome || cliente?.nome || "", codigo: cliente?.codigo ?? "",
      titulo: registro?.titulo ?? "", responsavel: eu.nome ?? "" };
    texto = preencherModelo(texto, vars).trim();
    if (canal === "email") texto = limparTextoEmail(texto);
    // o VEOS ainda nao anexa arquivos: texto que promete anexo e recusado para a IA corrigir (a pessoa pode anexar no Gmail)
    if (canal === "email" && /^(ia|mcp):/.test(origem) && prometeAnexo(texto)) throw new HttpError(400, "o texto fala em anexo, mas o VEOS ainda não anexa arquivos: reescreva oferecendo enviar o material depois (ex.: 'posso te enviar nosso caderno técnico')");
    // e-mail escrito pela IA sem assinatura: assina com o nome de quem pediu (quem vai confirmar o envio)
    // (se a IA ja terminou com o nome, so acrescenta a linha da VOICE: nada de nome repetido)
    if (canal === "email" && /^(ia|mcp):/.test(origem) && !/VOICE/i.test(texto.slice(-250))) {
      const quem = primeiroNome(eu.nome) || "Equipe";
      const ultima = texto.trimEnd().split("\n").pop()!.trim();
      texto = ultima.length <= 40 && ultima.toLowerCase().startsWith(quem.toLowerCase())
        ? `${texto.trimEnd()}\nVOICE Ambientes Inteligentes`
        : `${texto}\n\n${quem}\nVOICE Ambientes Inteligentes`;
    }
    const assunto = txt(corpo.assunto, 300) ? limparTextoEmail(preencherModelo(String(corpo.assunto), vars)).slice(0, 300) : null;
    const responder = txt(corpo.responder_a, 100);
    if (responder && !/^[A-Za-z0-9_-]{6,100}$/.test(responder)) throw new HttpError(400, "responder_a inválido (thread do Gmail)");
    // a IA preparou de novo para o mesmo destinatario no mesmo pedido: atualiza o rascunho (nunca dois e-mails iguais)
    if (destino && /^(ia|mcp):/.test(origem)) {
      const [ja] = await servico(`/rest/v1/mensagens_saida?origem=eq.${encodeURIComponent(origem)}&estado=eq.rascunho&canal=eq.${canal}&destinatario=eq.${encodeURIComponent(destino)}&criado_por=eq.${eu.user_id}${origem.startsWith("mcp:") ? `&criado_em=gt.${encodeURIComponent(new Date(Date.now() - 30 * 60_000).toISOString())}` : ""}&select=id&limit=1`);
      if (ja) {
        await servico(`/rest/v1/mensagens_saida?id=eq.${ja.id}&estado=eq.rascunho`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ assunto, corpo: texto, registro_id: registro?.id ?? null, cliente_id: cliente?.id ?? null, produtos: produtos.length ? produtos : null, ...(campanha ? { campanha_id: campanha.id } : {}) }) });
        return { id: ja.id, repetido: true, atualizado: true, canal, destinatario: destino, assunto, corpo: texto, tipo, registro_id: registro?.id ?? null, produtos: produtos.length ? produtos : undefined, envio: "rascunho atualizado (já existia um para este destinatário)", avisos: avisos.length ? avisos : undefined };
      }
    }
    const r = await rpc("mensagem_criar", { p: { chave: `${eu.user_id}:${chave}`, usuario: eu.user_id, canal, destinatario: destino, assunto, corpo: texto, setor_id: setor ?? registro?.setor_id ?? null, origem,
      tipo: responder ? "resposta" : tipo, registro_id: registro?.id ?? null, cliente_id: cliente?.id ?? null, responder_a: responder } });
    if ((produtos.length || campanha) && r?.id) {
      await servico(`/rest/v1/mensagens_saida?id=eq.${r.id}&estado=eq.rascunho`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ ...(produtos.length ? { produtos } : {}), ...(campanha ? { campanha_id: campanha.id } : {}) }) });
    }
    // o 1o toque da cadencia de parceiro vira ESTE e-mail personalizado (o modelo generico e descartado)
    if (registro?.id && tipo === "prospeccao") {
      await servico(`/rest/v1/mensagens_saida?chave=like.CAD:${registro.id}:*&estado=eq.rascunho&canal=eq.email&id=neq.${r.id}`, { method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ estado: "descartada", motivo_descarte: "substituído pelo e-mail personalizado preparado pela IA" }) }).catch((e) => console.error("descartar modelo da cadencia", e));
    }
    const via = canal === "email" ? await viaDeEnvio(responder).catch(() => null) : null;
    return { ...r, canal, destinatario: destino, assunto, corpo: texto, tipo, registro_id: registro?.id ?? null, cliente_id: cliente?.id ?? null,
      produtos: produtos.length ? produtos : undefined,
      parceiro: parceiro ? { id: parceiro.id, titulo: parceiro.titulo, novo: parceiro.novo } : undefined,
      campanha: campanha ? { id: campanha.id, titulo: campanha.titulo, material_aprovado: Boolean(campanha.dados?.aprovacao_material) } : undefined,
      avisos: avisos.length ? avisos : undefined,
      envio: canal === "email" ? (via?.info ? `pronto para enviar ${via.info.pelo} (precisa da confirmação do dono)` : "e-mail do VEOS não conectado: abra no e-mail e envie, ou conecte a Brevo ou o Gmail em Integrações") : "WhatsApp: abra no aplicativo e envie",
      falta_destinatario: !destino || undefined };
  }

  // ---- enviar pela Brevo ou pelo Gmail (confirmado por uma pessoa: clique, voz ou MCP com confirmado=true)
  if (raiz === "mensagens" && post && id && UUID_RE.test(id) && acao === "enviar") {
    const [m] = await servico(`/rest/v1/mensagens_saida?id=eq.${id}${visivel}${await filtroAutor(eu)}&select=*`);
    if (!m) throw new HttpError(404, "mensagem não encontrada");
    if (m.canal !== "email") throw new HttpError(400, "pelo VEOS só sai e-mail; WhatsApp é enviado pelo aplicativo");
    if (m.estado !== "rascunho") throw new HttpError(409, `esta mensagem já está ${m.estado}`);
    if (eu.papel !== "direcao" && eu.papel !== m.setor_id && m.criado_por !== eu.user_id) throw new HttpError(403, "só a direção, o setor da mensagem ou quem a preparou envia");
    const para = String(m.destinatario ?? "").trim().toLowerCase();
    if (!emailValido(para)) throw new HttpError(400, "falta um e-mail válido no destinatário: edite na Caixa de saída");
    const [b] = await servico(`/rest/v1/contatos_bloqueio?contato=eq.${encodeURIComponent(para)}&select=contato,motivo`);
    if (b) throw new HttpError(409, `este contato está na lista de bloqueio${b.motivo ? ` (${String(b.motivo).slice(0, 140)})` : " (pediu para não receber mensagens)"}`);
    // trava de custo/margem tambem no envio, para todo e-mail que sai da VOICE (rascunho antigo, da cadencia ou editado)
    const trava = await travaExterna(eu, m.tipo, para, [m.assunto, m.corpo, destaquesDe(m.produtos)]);
    if (trava.custo.length) throw new HttpError(400, avisoVazamento(trava.custo));
    if (trava.rt.length && eu.papel !== "direcao") throw new HttpError(403, avisoRT(trava.rt));
    // mensagem ligada a uma campanha do Marketing so sai com o material aprovado pela direcao (quem e quando ficam na campanha)
    const camp = await campanhaDoEnvio(m);
    if (camp && !camp.dados?.aprovacao_material) throw new HttpError(409, `o material da campanha ${camp.titulo} ainda não foi aprovado pela direção: a mensagem só sai depois da aprovação (Prospecção → Escritórios pelo CNPJ → Campanhas)`);
    // por onde sai: o pedido (via), a resposta a uma conversa do Gmail, o padrao de Integracoes; robo de teste so simula
    const pedido = ["gmail", "brevo"].includes(String(corpo.via ?? "")) ? String(corpo.via) as "gmail" | "brevo" : null;
    const cam = ehTeste(eu) ? null : await caminhosDeEnvio();
    const via = !cam ? "simulado" : escolherViaEmail({ gmail: Boolean(cam.ponte), brevo: Boolean(cam.brevo), padrao: cam.padrao, pedido, responderA: m.responder_a });
    if (!via) {
      throw new HttpError(409, pedido
        ? `${VIAS_EMAIL[pedido].nome} não está pronto para enviar (desconectado${pedido === "brevo" ? " ou remetente sem confirmar" : ""}): Ajustes → Integrações`
        : "o VEOS ainda não tem por onde enviar e-mail: conecte a Brevo ou o Gmail em Ajustes → Integrações (ou abra no seu e-mail, envie e marque como enviada)");
    }
    const hoje = await enviadosHoje();
    if (via === "gmail" && hoje.gmail >= LIMITE_GMAIL_DIA) throw new HttpError(429, `limite de ${LIMITE_GMAIL_DIA} e-mails por dia pelo Gmail atingido (o Gmail gratuito aceita cerca de 100)${cam?.brevo ? "; mande pela Brevo" : "; o restante fica para amanhã"}`);
    if (via === "brevo" && hoje.brevo >= LIMITE_BREVO_DIA) throw new HttpError(429, `limite de ${LIMITE_BREVO_DIA} e-mails por dia pela Brevo atingido (plano grátis: 300)${cam?.ponte ? "; mande pelo Gmail" : "; o restante fica para amanhã"}`);
    const prospeccao = m.tipo === "prospeccao";
    if (prospeccao && hoje.prospeccao >= LIMITE_PROSPECCAO_DIA) throw new HttpError(429, `limite de ${LIMITE_PROSPECCAO_DIA} e-mails de prospecção por dia (contato 1:1, nada de disparo em massa)`);
    if (prospeccao) {
      const desde = new Date(Date.now() - 30 * 86_400_000).toISOString();
      // envio simulado (robo de teste) nao conta: so o que saiu de verdade (Gmail ou marcado como enviado por uma pessoa)
      const [ja] = await servico(`/rest/v1/mensagens_saida?estado=eq.enviada&tipo=eq.prospeccao&destinatario=ilike.${encodeURIComponent(para)}&enviada_em=gt.${encodeURIComponent(desde)}${ehTeste(eu) ? "&via=eq.simulado" : "&or=(via.is.null,via.neq.simulado)"}&select=enviada_em&limit=1`);
      if (ja) throw new HttpError(409, `este endereço já recebeu uma apresentação em ${new Date(ja.enviada_em).toLocaleDateString("pt-BR")}; o próximo toque é pela cadência`);
    }
    // reserva (evita envio em dobro com dois cliques ou duas abas)
    const solta = new Date(Date.now() - 2 * 60_000).toISOString();
    const reservada = await servico(`/rest/v1/mensagens_saida?id=eq.${id}&estado=eq.rascunho&or=(enviando_em.is.null,enviando_em.lt.${encodeURIComponent(solta)})`, { method: "PATCH", headers: { Prefer: "return=representation" }, body: JSON.stringify({ enviando_em: new Date().toISOString() }) });
    if (!reservada.length) throw new HttpError(409, "este e-mail já está sendo enviado");
    const texto = prospeccao ? comRodapeSaida(m.corpo).slice(0, 5000) : m.corpo;
    const confirmacao = ["tela", "voz", "mcp", "lote"].includes(String(corpo.confirmacao)) ? String(corpo.confirmacao) : "tela";
    let envio: { id: string | null; thread_id: string | null; cota_email: number | null };
    let corpoEnviado = texto;
    try {
      if (via === "simulado" || !cam) envio = { id: `simulado-${id.slice(0, 8)}`, thread_id: null, cota_email: null };
      else if (via === "brevo") {
        // visual da VOICE (logotipo, cartoes de produto com foto, botao do WhatsApp, assinatura); sai pelo remetente do
        // dominio autenticado (contato@) e a resposta volta para o Gmail da VOICE (replyTo), onde o VEOS a le
        const produtos = await produtosParaEmail(m.produtos).catch((e) => { console.error("vitrine (envio)", e); return []; });
        const visual = montarEmail({ texto, assunto: m.assunto ?? "", tipo: m.tipo, produtos });
        const r = await enviarPelaBrevo(cam.brevo!, { id, para, assunto: m.assunto ?? "", texto: visual.texto, html: visual.html, responderPara: cam.ponte?.conta ?? cam.brevo!.conta ?? null, nome: NOME_REMETENTE, tipo: m.tipo });
        envio = { id: r.id, thread_id: null, cota_email: null };
        corpoEnviado = visual.texto;
      } else envio = await chamarPonte("enviar", { para, assunto: m.assunto ?? "", corpo: texto, thread_id: m.responder_a ?? undefined, nome_remetente: NOME_REMETENTE }, cam.ponte);
    } catch (e) {
      const msg = (e as Error).message ?? "falha";
      await servico(`/rest/v1/mensagens_saida?id=eq.${id}`, { method: "PATCH", headers: { Prefer: "return=minimal" }, body: JSON.stringify({ enviando_em: null, erro_envio: msg.slice(0, 300) }) }).catch(() => {});
      await registrarAcao(eu.user_id, "email_enviado", `FALHOU ${VIAS_EMAIL[via as "brevo" | "gmail"]?.pelo ?? ""} para ${para}: ${msg}`, false, req.headers.get("X-VEOS-Origem") ?? confirmacao);
      throw e;
    }
    await rpc("mensagem_registrar_envio", { p: { id, usuario: eu.user_id, via, provedor_id: envio.id, thread_id: envio.thread_id, corpo: corpoEnviado.slice(0, 5000), confirmacao } });
    // o toque da cadencia que este e-mail cumpre vira "feito"
    const chaves = [m.chave, m.registro_id && prospeccao ? `CAD:${m.registro_id}:parceiro_prospeccao:1` : null].filter((c) => typeof c === "string" && c.startsWith("CAD:"));
    if (chaves.length) {
      await servico(`/rest/v1/tarefas?chave=in.(${chaves.map((c) => `"${c}"`).join(",")})&estado=eq.aberta`, { method: "PATCH", headers: { Prefer: "return=minimal" },
        body: JSON.stringify({ estado: "feita", concluida_em: new Date().toISOString(), concluida_por: eu.user_id }) }).catch((e) => console.error("toque da cadencia", e));
    }
    await registrarAcao(eu.user_id, "email_enviado", `${m.tipo} ${VIAS_EMAIL[via as "brevo" | "gmail"]?.pelo ?? "(simulado)"} para ${para}: ${String(m.assunto ?? "").slice(0, 110)}`, true, req.headers.get("X-VEOS-Origem") ?? confirmacao);
    return { ok: true, id, estado: "enviada", para, via, pelo: VIAS_EMAIL[via as "brevo" | "gmail"]?.pelo ?? null, cota_restante: envio.cota_email ?? null, enviados_hoje: hoje.todos + 1, limite_dia: limiteDoDia(via) };
  }

  if (raiz === "mensagens" && post && id && UUID_RE.test(id) && ["enviada", "descartada"].includes(acao)) {
    const [m] = await servico(`/rest/v1/mensagens_saida?id=eq.${id}${visivel}&select=id`);
    if (!m) throw new HttpError(404, "mensagem não encontrada");
    return await rpc("mensagem_marcar", { p_id: id, p_estado: acao, p_usuario: eu.user_id, p_motivo: txt(corpo.motivo, 500) });
  }
  throw new HttpError(404, "rota inexistente");
}

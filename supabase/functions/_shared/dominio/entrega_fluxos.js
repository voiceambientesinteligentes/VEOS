// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/entrega_fluxos.js - nao editar a mao.
// Entrega da casa pela conversa (IA do VEOS e MCP): diz se dá para finalizar, o que falta, as frases de cada ambiente, o link do
// cliente e, se liberado, finaliza. A trava é a mesma da tela e do servidor (entrega_casa.js).
import { hojeSP } from "./dia.js";
import { finalizarEntrega, guiaDaCasa, travaDaEntrega } from "./entrega_casa.js";
import { achar } from "./instalacao_fluxos.js";

const frases = (c) => [...c.itens.flatMap((i) => i.frases.map((f) => f.texto)), ...c.frases.map((f) => (f.faz ? `${f.texto} (${f.faz})` : f.texto))];

export async function prepararEntrega({ instalacao, finalizar, link }, chamar) {
  const a = await achar(instalacao, chamar);
  if (a.escolher) return a.escolher;
  const d = await chamar("GET", `instalacoes/${a.id}`), k = d.instalacao, f = d.ficha, trava = travaDaEntrega(f, d.arquivos), g = guiaDaCasa({ titulo: k.imovel.nome, ficha: f }), feita = f.etapa === "Aceita";
  const r = { cliente: k.cliente.nome, imovel: k.imovel.nome, etapa: f.etapa, tela: `#/instalacoes/${a.id}?aba=entrega`,
    ambientes: g.comodos.map((c) => ({ ambiente: c.nome, conferido: Boolean(f.entrega?.conferidos?.[c.id]), frases: frases(c) })), casa_toda: frases(g.casa), sozinha: g.casa.sozinha.map((x) => `${x.nome}: ${x.quando}`),
    explicar_pessoalmente: g.fora.length ? g.fora : undefined, guia_do_cliente: d.guia?.ativo ? `link ligado, aberto ${d.guia.acessos} vez(es)` : "sem link" };
  if (trava) return { ...r, ok: false, situacao: feita ? `Já estava aceita, mas ${trava.titulo.charAt(0).toLowerCase()}${trava.titulo.slice(1)}.` : "Entrega não finalizada.", falta_no_backup: trava.faltas, proximo_passo: "Fazer o backup (veos_backup_alexa mostra de onde parou e veos_guardar_backup_alexa grava). Sem ele não finaliza e o link do cliente não sai.", abrir_o_backup: `#/instalacoes/${a.id}?aba=backup` };
  let situacao = feita ? "Entrega já finalizada." : "Liberada: o backup está completo.";
  if (finalizar === true && !feita) {
    const s = await chamar("POST", `instalacoes/${a.id}`, { base: k.revisao, ficha: finalizarEntrega(f, { hoje: hojeSP() }) });
    r.etapa = s.ficha?.etapa ?? "Aceita"; situacao = "Entrega finalizada.";
  }
  if (link === true) r.link_do_cliente = (await chamar("POST", `instalacoes/${a.id}/guia`, {})).link;
  const semConferir = r.ambientes.filter((c) => !c.conferido).map((c) => c.ambiente);
  return { ok: true, situacao, ...r, aviso: semConferir.length ? `Ambientes ainda sem conferir: ${semConferir.join(", ")}.` : undefined };
}

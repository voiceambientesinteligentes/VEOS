// IMPORTA OS CLIENTES DO BACKUP DO ZOHO para o cadastro do VEOS (DEM-00011). Por padrao so SIMULA.
//   node scripts/online.mjs scripts/importar-clientes-zoho.mjs --backup=<pasta> --usuario=<uuid do dono> [--relatorio=<arquivo.csv>] [--empresas=<regex>] [--gravar]
// Pode rodar de novo: a chave e o contato do Zoho sao unicos, entao quem ja entrou nao se repete nem e alterado.
// Usa public.cliente_salvar (historico e numeracao proprios). Nao envia nada a ninguem.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chaveNome, lerCsv, montarImportacao } from "./lib/clientes-zoho.mjs";

const arg = (n) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3);
const pasta = arg("backup"), usuario = arg("usuario"), gravar = process.argv.includes("--gravar");
if (!pasta || !/^[0-9a-f-]{36}$/.test(usuario ?? "")) throw new Error("informe --backup=<pasta> e --usuario=<uuid>");
const { SUPABASE_URL: URL_BASE, SUPABASE_SERVICE_ROLE_KEY: CHAVE } = process.env;
if (!URL_BASE || !CHAVE) throw new Error("rode pelo scripts/online.mjs");

const ler = (p) => { try { return lerCsv(readFileSync(join(pasta, p), "utf8")); } catch (e) { if (e.code === "ENOENT") return []; throw e; } };
const contatos = ler("extraido-books/Contatos.csv").filter((c) => c["Contact Type"] === "customer");
if (!contatos.length) throw new Error("extraido-books/Contatos.csv não encontrado ou vazio");
const orcamentos = await rest("zoho_registros?produto=eq.books&modulo=eq.estimates&select=cliente_id:dados->>customer_id,obra:dados->>zcrm_potential_name,pessoas:dados->contact_persons_details,cobranca:dados->billing_address,entrega:dados->shipping_address&order=dados->>date.desc&limit=2000");
const { clientes, pulados } = montarImportacao({ orcamentos, empresas: arg("empresas") ? new RegExp(arg("empresas"), "i") : null, negocios: ler("extraido-crm/Data/Deals_001.csv"), contatos, pessoas: ler("extraido-books/Pessoas_de_contato.csv"), contas: ler("extraido-crm/Data/Accounts_001.csv"), contatosCrm: ler("extraido-crm/Data/Contacts_001.csv") });

async function rest(rota, corpo) {
  const r = await fetch(`${URL_BASE}/rest/v1/${rota}`, { method: corpo ? "POST" : "GET", headers: { apikey: CHAVE, Authorization: `Bearer ${CHAVE}`, "Content-Type": "application/json" }, body: corpo ? JSON.stringify(corpo) : undefined });
  const d = await r.json().catch(() => null);
  if (!r.ok) throw new Error(d?.message ?? `HTTP ${r.status}`);
  return d;
}

const existentes = await rest(`clientes?criado_por=eq.${usuario}&select=id,codigo,nome,documento,estado,zoho_contact_id&limit=5000`);
const porZoho = new Map(existentes.filter((e) => e.zoho_contact_id).map((e) => [e.zoho_contact_id, e]));
const porNome = new Map(existentes.filter((e) => !e.zoho_contact_id && e.estado === "ativo").map((e) => [chaveNome(e.nome), e]));
const docs = new Set(existentes.map((e) => e.documento).filter(Boolean));

const linhas = [], contagem = { criado: 0, ja_existia: 0, mesmo_nome: 0, erro: 0, simulado: 0 };
async function tratar(c) {
  const { dados, inativo, faltando, erros } = c;
  let situacao = "simulado", codigo = "", detalhe = "";
  const ja = porZoho.get(dados.zoho_contact_id), igual = porNome.get(chaveNome(dados.nome));
  if (ja) { situacao = "ja_existia"; codigo = ja.codigo; }
  else if (igual) { situacao = "mesmo_nome"; codigo = igual.codigo; detalhe = "já há cliente do VEOS com este nome: não dupliquei"; }
  else if (erros.length) { situacao = "erro"; detalhe = erros.join(" "); }
  else {
    if (dados.documento && docs.has(dados.documento)) { dados.observacao += " CPF/CNPJ já usado em outro cliente."; dados.documento = null; }
    if (dados.documento) docs.add(dados.documento);
    if (gravar) {
      try {
        const r = await rest("rpc/cliente_salvar", { p: { chave: `zoho-backup:${dados.zoho_contact_id}`, usuario, dados } });
        if (inativo) await rest("rpc/cliente_salvar", { p: { chave: `zoho-backup:${dados.zoho_contact_id}`, usuario, id: r.id, dados: { estado: "inativo" } } });
        situacao = r.repetido ? "ja_existia" : "criado"; codigo = r.codigo;
      } catch (e) { situacao = "erro"; detalhe = String(e.message ?? e); }
    }
  }
  contagem[situacao]++;
  linhas.push({ codigo, nome: dados.nome, situacao, estado: inativo ? "inativo" : "ativo", tipo: dados.tipo, faltando: faltando.join(", "), telefone: dados.telefone ?? "", email: dados.email ?? "", cidade: dados.cidade ?? "", uf: dados.uf ?? "", endereco: dados.endereco_obra ?? "", documento: dados.documento ? "sim" : "", detalhe, observacao: dados.observacao });
}
// em ordem de cadastro no Zoho (o codigo CLI- segue a mesma ordem), um de cada vez
for (const c of clientes) await tratar(c);

if (arg("relatorio")) {
  const cab = Object.keys(linhas[0]), aspas = (v) => `"${String(v ?? "").replaceAll('"', '""')}"`;
  writeFileSync(arg("relatorio"), "\uFEFF" + [cab.join(";"), ...linhas.map((l) => cab.map((k) => aspas(l[k])).join(";")), ...pulados.map((p) => cab.map((k) => aspas(k === "nome" ? p.nome : k === "situacao" ? "pulado" : k === "detalhe" ? p.motivo : "")).join(";"))].join("\r\n"));
}
const sem = (campo) => linhas.filter((l) => l.faltando.split(", ").includes(campo)).length;
console.log(JSON.stringify({ modo: gravar ? "GRAVADO" : "SIMULAÇÃO", no_backup: contatos.length, pulados, ...contagem, ativos: linhas.filter((l) => l.estado === "ativo").length, inativos: linhas.filter((l) => l.estado === "inativo").length, sem_telefone: sem("telefone"), sem_email: sem("e-mail"), sem_endereco: sem("endereço"), sem_documento: sem("CPF/CNPJ"), sem_nenhum_contato: linhas.filter((l) => !l.telefone && !l.email).length, erros: linhas.filter((l) => l.situacao === "erro").map((l) => `${l.nome}: ${l.detalhe}`) }, null, 1));
if (contagem.erro) process.exitCode = 1;

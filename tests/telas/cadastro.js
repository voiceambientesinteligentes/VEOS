// Cadastro completo na ficha do cliente: checklist por etapa, preencher no lugar e orcamento de terceiros, com a API simulada (dados TESTE).
import { api } from "../js/data/api.js";
import { checklistDoCliente, compararTerceiros, normalizarCadastro, normalizarDetalhe } from "../js/domain/cadastro_cliente.js";
import { telaCliente } from "../js/ui/views/clientes.js";
import { rodar } from "./_kit.js";

const caso = location.hash.slice(1) || "checklist", ID = "11111111-1111-4111-8111-111111111111";
const cli = { id: ID, codigo: "CLI-T1", tipo: "pf", nome: "Família TESTE", telefone: "47999990000", endereco_obra: "Rua TESTE, 10", aceita_contato: true, estado: "ativo", criado_em: "2026-12-20T12:00:00Z" };
const orcamentos = [{ id: "o1", numero: "ORV-T1", versao: 1, estado: "enviado", valor_total: "112000.00", atualizado_em: "2026-12-20T12:00:00Z" }];
let cadastro = { area_m2: "320" }; const arquivos = [{ id: "a1", tipo: "Planta", nome: "planta-teste.pdf", tem_arquivo: true, detalhe: {}, arquivado: false, enviado_em: "2026-12-20T12:00:00Z" }], enviados = [];
const instalacoes = [{ id: ID, codigo: "INS-T1", etapa: "Em bancada", equipamentos: 2, usa_alexa: true, conta_alexa: null, backup: { estado: "incompleto", faltas: ["anotar o e-mail da conta da Alexa"] } }];
const ve = caso !== "marketing";
const completo = () => ({ checklist: checklistDoCliente({ cliente: cli, cadastro, arquivos, orcamentos, instalacoes }), cadastro, arquivos: ve ? arquivos : null, instalacoes, comparacao: ve ? compararTerceiros(arquivos, orcamentos) : [], pode: { arquivos: ve } });
Object.assign(api, {
  cliente: async () => ({ cliente: cli, ...completo(), orcamentos, pedidos: [], oportunidades: [], historico: [], parcelas: null, contratos: null, atividades: [] }),
  clienteCadastro: async () => completo(),
  clienteCadastroSalvar: async (_i, d) => { enviados.push(d); const { dados, erros } = normalizarCadastro(d.cadastro ?? {}); if (erros.length) throw new Error(erros.join(" ")); cadastro = { ...cadastro, ...dados, dispensados: { ...cadastro.dispensados, ...(d.dispensar ?? {}) } }; return { ok: true }; },
  clienteSalvar: async (d) => { enviados.push(d); Object.assign(cli, d); return { id: ID }; },
  clienteAcao: async (_i, rota, d) => { enviados.push([rota, d]); arquivos.push({ id: "a2", tipo: d.tipo, nome: "x", detalhe: normalizarDetalhe(d.detalhe), enviado_em: "2026-12-25T12:00:00Z" }); return {}; },
  instalacoes: async () => ({ instalacoes: [], imoveis_sem_instalacao: [], pode: { ver: true, editar: true } }),
});
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

rodar(async (v) => {
  const exigir = (...xs) => { for (const x of xs) if (!v.textContent.includes(x)) throw new Error(`falta: ${x}`); };
  await telaCliente(v, ID); await espera(30);
  const p = v.querySelector("#cadastro"), item = (t) => [...p.querySelectorAll(".in-item")].find((b) => b.querySelector("strong").textContent === t);
  const enviar = async () => { p.querySelector("form").dispatchEvent(new Event("submit", { cancelable: true })); await espera(60); };
  exigir("Falta agora:", "Primeiro contato", "Visita e projeto", "Proposta e contrato", "Automação e backup", "Entrega", "Editar dados");
  if (v.querySelector(".zoho-grade").textContent.includes("—")) throw new Error("o topo não deve mostrar campo vazio");
  if (caso === "checklist") {
    exigir("planta-teste.pdf", "320", "INS-T1: falta anotar o e-mail da conta da Alexa");
    item("Backup da casa (Alexa e central)").click(); await espera(20);
    if (!p.querySelector(`a[href="#/instalacoes/${ID}?aba=backup"]`)) throw new Error("não leva ao backup da casa");
  } else if (caso === "preencher") {
    item("Arquiteto ou designer").click(); await espera(20);
    p.querySelector("#cad-arquiteto").value = "Arquiteta TESTE"; p.querySelector("#cad-arquiteto-t").value = "4799"; await enviar();
    exigir("Arquiteta TESTE · 4799");
    if (!p.querySelector("#cad-construtora")) throw new Error("não abriu o próximo que falta");
    [...p.querySelectorAll("button")].find((b) => b.textContent === "Não se aplica").click(); await espera(60);
    exigir("Não se aplica"); if (enviados.at(-1).dispensar?.construtora !== true) throw new Error("não dispensou");
    item("E-mail").click(); await espera(20); p.querySelector("#cad-email").value = "a@exemplo.invalid"; await enviar();
    if (cli.email !== "a@exemplo.invalid") throw new Error("não gravou o e-mail");
    item("CEP").click(); await espera(20); p.querySelector("#cad-cep").value = "12"; await enviar(); exigir("são 8 números");
  } else if (caso === "terceiros") {
    item("Orçamento de terceiros").click(); await espera(20);
    p.querySelector("#cad-terceiros-emp").value = "Empresa TESTE"; p.querySelector("#cad-terceiros-valor").value = "100.000,00"; await enviar();
    exigir("Empresa TESTE", "12% acima");
  } else {
    item("Planta do projeto").click(); await espera(20); exigir("Seu perfil não vê os arquivos do cliente");
  }
});

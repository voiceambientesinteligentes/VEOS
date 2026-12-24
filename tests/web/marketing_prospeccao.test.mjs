// Correcoes da varredura de 22/12/2026 (marketing, IA e prospeccao). Casos SINTETICOS (CNPJs e nomes inventados).
//   - IA: "FEITO: Criada demanda DEM-00000" sem nenhuma acao executada ganha aviso e o bloco vira NAO EXECUTADO;
//   - trava de material externo: "acima do custo", RT/comissao/reserva tecnica, qualquer tipo de mensagem para fora;
//   - modelo com {{nome}} vazio nao gera "Ola,," e mantem a linha em branco depois da saudacao;
//   - escritorio do CNPJ vira PARCEIRO (nao lead) e o lote para campanha respeita bloqueio, limite e duplicados.
import { test } from "node:test";
import assert from "node:assert/strict";
import { afirmaQueFez, AVISO_NADA_EXECUTADO, conferirFeito } from "../../supabase/functions/_shared/ia/texto.ts";
import { avisoRT, conferirMensagemExterna, destinoInterno, mencoesDeRT, vazamentosDeCusto } from "../../apps/web/js/domain/campanha.js";
import { preencherModelo } from "../../apps/web/js/domain/web_contatos.js";
import { LIMITE_LOTE, montarParceiro, planejarLote } from "../../apps/web/js/domain/escritorios_cnpj.js";
import { cadenciaDoRegistro } from "../../apps/web/js/domain/comercial.js";

// ---------------------------------------------------------------- IA: afirmou que fez sem ter feito
test("IA: 'FEITO' e 'Criada demanda' sem acao executada ganham aviso no topo e o bloco vira NAO EXECUTADO", () => {
  const resp = "RESUMO\nRecomendo 4 VLANs.\n\nFEITO: Criada demanda interna (DEM-00000 / DEC-0000) para padronizar.\n\nLACUNAS\n• nenhuma";
  const r = conferirFeito(resp, false);
  assert.equal(r.aviso, AVISO_NADA_EXECUTADO);
  assert.match(r.aviso, /nada foi executado no VEOS nesta resposta/);
  assert.match(r.texto, /^NÃO EXECUTADO \(só proposta\): Criada demanda/m);
  assert.ok(!/\bFEITO\b/.test(r.texto));
  assert.ok(!/DEM-00000|DEC-0000/.test(r.texto), "codigo so de zeros sai do texto");
  assert.deepEqual(r.zeros, ["DEM-00000", "DEC-0000"]);
});

test("IA: com acao executada o texto fica, mas codigo so de zeros continua recusado", () => {
  const r = conferirFeito("FEITO\n• Tarefa criada (TAR-00012)\n• Demanda DEM-00000", true);
  assert.equal(r.aviso, "");
  assert.match(r.texto, /^FEITO/);
  assert.match(r.texto, /TAR-00012/);
  assert.match(r.texto, /\[código inexistente\]/);
});

test("IA: resposta de opiniao comum nao dispara o aviso (sem falso alarme)", () => {
  for (const t of [
    "RESUMO\nPreparei abaixo uma análise do funil. O orçamento enviado ao cliente em 10/12 segue sem resposta.",
    "RESUMO\nO caixa atualizado mostra R$ 1.000,00. PENDÊNCIAS: decidir a meta.",
    "Sugiro criar uma demanda para o padrão de VLAN (peça \"Crie a demanda…\").",
  ]) {
    assert.equal(afirmaQueFez(t), false, t);
    assert.equal(conferirFeito(t, false).aviso, "", t);
  }
  for (const t of ["Criei a tarefa para o técnico.", "• Registrada a decisão de usar VLAN 10.", "Lead cadastrado. Agendada uma reunião com o escritório."]) {
    assert.equal(afirmaQueFez(t), true, t);
  }
});

// ---------------------------------------------------------------- trava de material externo
test("trava: 'acima do custo' e variantes contam como custo interno; 'sem custo para o escritorio' continua livre", () => {
  assert.equal(vazamentosDeCusto("Trabalhamos com 20% acima do custo.")[0].trecho, "acima do custo");
  assert.ok(vazamentosDeCusto("markup sobre o custo do equipamento").length >= 1);
  assert.ok(vazamentosDeCusto("cobramos em cima do custo").length);
  assert.deepEqual(vazamentosDeCusto("O café técnico é sem custo para o escritório e evita custo de retrabalho."), []);
});

test("trava: RT, comissao e reserva tecnica viram aviso; 'comissionamento' (entrega tecnica) nao", () => {
  assert.deepEqual(mencoesDeRT("Pagamos 10% de RT ao arquiteto e a reserva técnica na assinatura.").map((x) => x.motivo), ["RT", "reserva técnica"]);
  assert.equal(mencoesDeRT("A comissão é paga na entrega.")[0].motivo, "comissão");
  assert.deepEqual(mencoesDeRT("Agendamos o comissionamento do sistema e a arte do convite."), []);
  assert.match(avisoRT(mencoesDeRT("10% de RT")), /BIB-0105/);
  assert.equal(avisoRT([]), "");
});

test("trava: vale para TODA mensagem externa (avulsa com destino, proposta...), nao so prospeccao", () => {
  const corpo = "trabalhamos com margem de 30% e nosso custo do equipamento é baixo";
  const avulsa = conferirMensagemExterna({ tipo: "avulsa", destinatario: "arquiteto@exemplo.com", textos: ["Oi", corpo] });
  assert.equal(avulsa.externa, true);
  assert.ok(avulsa.custo.length >= 2);
  assert.ok(conferirMensagemExterna({ tipo: "proposta", destinatario: null, textos: [corpo] }).custo.length, "proposta sem destino tambem");
  assert.ok(conferirMensagemExterna({ tipo: "prospeccao", destinatario: "x@y.com", textos: ["10% de RT"] }).rt.length);
  // interna: dominio da VOICE, e-mail de membro e e-mail avulso/interno ainda sem destino (resumo do dia)
  assert.equal(conferirMensagemExterna({ tipo: "avulsa", destinatario: "fernando@voiceambientesinteligentes.com", textos: [corpo] }).externa, false);
  assert.equal(conferirMensagemExterna({ tipo: "interna", destinatario: "fernando@voiceambientesinteligentes.com", textos: [corpo] }).externa, false);
  assert.equal(conferirMensagemExterna({ tipo: "avulsa", destinatario: "Diretor@Gmail.com", textos: [corpo] }, { emails: ["diretor@gmail.com"] }).externa, false);
  assert.equal(conferirMensagemExterna({ tipo: "avulsa", destinatario: "", textos: ["Margem do mês"] }).externa, false);
  assert.equal(conferirMensagemExterna({ tipo: "interna", canal: "email", destinatario: null, textos: ["Margem do mês"] }).externa, false);
  assert.equal(destinoInterno("47999998888"), false);
});

test("trava (V1): o tipo 'interna' nao desliga a trava quando o destino e de fora, e WhatsApp e sempre conferido", () => {
  const corpo = "trabalhamos com margem de 30%";
  const t = conferirMensagemExterna({ tipo: "interna", destinatario: "arq@example.com", textos: [corpo] });
  assert.equal(t.externa, true);
  assert.ok(t.custo.length);
  assert.ok(conferirMensagemExterna({ tipo: "interna", canal: "whatsapp", destinatario: "47999990000", textos: [corpo] }).custo.length, "WhatsApp interna com numero");
  assert.ok(conferirMensagemExterna({ tipo: "avulsa", canal: "whatsapp", destinatario: "", textos: [corpo] }).custo.length, "WhatsApp avulsa sem numero (wa.me escolhe o contato)");
  assert.ok(conferirMensagemExterna({ tipo: "interna", canal: "whatsapp", destinatario: null, textos: ["10% de RT"] }).rt.length);
  // marcar como enviada: sem destino tambem conta como externa (saiu para alguem pelo mailto)
  assert.ok(conferirMensagemExterna({ tipo: "avulsa", destinatario: "", textos: [corpo] }, { enviando: true }).custo.length);
});

// ---------------------------------------------------------------- modelo com nome vazio
test("modelo: {{nome}} vazio nao gera 'Ola,,' e a linha em branco depois da saudacao fica", () => {
  assert.equal(preencherModelo("Ola, {{nome}},\n\nPreparamos o caderno técnico.", { nome: "" }), "Ola,\n\nPreparamos o caderno técnico.");
  assert.equal(preencherModelo("Olá,\n\nGostaríamos de apresentar a VOICE.", {}), "Olá,\n\nGostaríamos de apresentar a VOICE.");
  assert.equal(preencherModelo("Olá, {{nome}}!\nTudo bem?", { nome: "" }), "Olá!\nTudo bem?");
  assert.equal(preencherModelo("Olá, {{nome}},\n\nTexto", { nome: "Ana" }), "Olá, Ana,\n\nTexto");
  assert.equal(preencherModelo("Bem-vinda, {{titulo}}! {{responsavel}}", { titulo: "Maria", responsavel: "Fernando" }), "Bem-vinda, Maria! Fernando");
});

// ---------------------------------------------------------------- escritorio do CNPJ vira parceiro
const E = (o = {}) => ({ cnpj: "12345678000190", razao_social: "ESTUDIO TESTE LTDA", nome_fantasia: "ESTUDIO TESTE ARQUITETURA", area: "arquitetura", municipio: "ITAJAI", bairro: "CENTRO",
  telefones: ["(47) 3333-4444"], email: "contato@estudioteste.example", lead_registro_id: null, ...o });

test("virar parceiro: registro 'parceiro' prospectado (cadencia de parceiro), nivel C, contato a descobrir; so e-mail basta", () => {
  const { erros, registro } = montarParceiro(E(), "2026-12-22");
  assert.deepEqual(erros, []);
  assert.equal(registro.setor, "vendas");
  assert.equal(registro.tipo, "parceiro");
  assert.equal(registro.estado, "prospectado");
  assert.equal(registro.titulo, "Estudio Teste Arquitetura · Itajai (prospecção)");
  assert.deepEqual(registro.dados, { tipo_parceiro: "arquiteto", escritorio: "Estudio Teste Arquitetura", contato: "a descobrir", nivel: "C", ultimo_contato: "2026-12-22", telefone: "(47) 3333-4444", email: "contato@estudioteste.example", bairro: "Centro", cidade: "Itajai" });
  assert.equal(cadenciaDoRegistro(registro).id, "parceiro_prospeccao");
  assert.equal(montarParceiro(E({ area: "interiores" }), "2026-12-22").registro.dados.tipo_parceiro, "designer_interiores");
  const soEmail = montarParceiro(E({ telefones: [] }), "2026-12-22");
  assert.deepEqual(soEmail.erros, []);
  assert.equal("telefone" in soEmail.registro.dados, false);
  assert.match(montarParceiro(E({ telefones: [], email: null }), "2026-12-22").erros[0], /nem e-mail/);
  assert.match(montarParceiro(null, "2026-12-22").erros[0], /não encontrado/);
});

test("lote para campanha: pula ja convertido, bloqueado, e-mail repetido e o que passa do limite do dia", () => {
  const lista = [
    E({ cnpj: "11111111000111" }),
    E({ cnpj: "22222222000122", lead_registro_id: "x" }),
    E({ cnpj: "33333333000133", email: "sair@bloqueado.example" }),
    E({ cnpj: "44444444000144", email: "contato@estudioteste.example" }), // mesmo e-mail do primeiro
    E({ cnpj: "55555555000155", email: null, telefones: ["(47) 99999-1111"] }),
    E({ cnpj: "66666666000166", email: "outro@escritorio.example" }),
    E({ cnpj: "11111111000111" }), // repetido na selecao
  ];
  const r = planejarLote(lista, { hoje: "2026-12-22", bloqueados: new Set(["sair@bloqueado.example", "47999991111"]), restante: 1 });
  assert.deepEqual(r.criar.map((x) => x.cnpj), ["11111111000111"]);
  const motivo = Object.fromEntries(r.pulados.map((p) => [p.cnpj, p.motivo]));
  assert.match(motivo["22222222000122"], /já virou/);
  assert.match(motivo["33333333000133"], /bloqueio/);
  assert.match(motivo["44444444000144"], /mesmo e-mail/);
  assert.match(motivo["55555555000155"], /bloqueio/);
  assert.match(motivo["66666666000166"], /limite do dia/);
  assert.equal(r.pulados.length, 5);
  // robo de teste nao marca o escritorio: pode repetir; o limite nunca passa de LIMITE_LOTE
  assert.equal(planejarLote([E({ lead_registro_id: "x" })], { hoje: "2026-12-22", ignorarConvertidos: true }).criar.length, 1);
  const muitos = Array.from({ length: 40 }, (_, i) => E({ cnpj: String(10000000000000 + i), email: `e${i}@x.example` }));
  assert.equal(planejarLote(muitos, { hoje: "2026-12-22", restante: 999 }).criar.length, LIMITE_LOTE);
});

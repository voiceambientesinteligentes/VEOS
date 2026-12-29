// Kit do painel do morador, gerado neste navegador: o mesmo pacote da bancada (painel, estilo, instrucoes) + o
// dashboard.yaml deste imovel. Vai so nome, ambiente e entidade: nada de cliente, orcamento, rede, notas ou backup.
import { guiaDoMorador } from "../domain/entrega_casa.js";
import { controlesDoMorador, dashboardDoKit, VERSAO_PAINEL } from "../domain/instalacao.js";
import { criarZip } from "../domain/zip.js";

const ler = async (nome) => { const r = await fetch(`kit/${nome}`); if (!r.ok) throw new Error("não foi possível montar o kit; recarregue a página"); return new Uint8Array(await r.arrayBuffer()); };

export async function gerarKit({ titulo, ficha }) {
  const [js, css, instalar, ps1] = await Promise.all(["voice-casa.js", "soft.css", "INSTALAR.md", "instalar-recursos.ps1"].map(ler));
  return criarZip([
    { nome: `www/voice-casa/${VERSAO_PAINEL}/voice-casa.js`, dados: js }, { nome: `www/voice-casa/${VERSAO_PAINEL}/soft.css`, dados: css },
    { nome: "dashboard.yaml", dados: JSON.stringify(dashboardDoKit(titulo, ficha), null, 2) }, { nome: "GUIA-DO-MORADOR.md", dados: guiaDoMorador(titulo, ficha) }, { nome: "INSTALAR.md", dados: instalar }, { nome: "instalar-recursos.ps1", dados: ps1 },
  ]);
}

/** O mesmo componente que o morador usa, com estados de mentira (nenhum comando sai daqui). */
export async function previaDoPainel(titulo, ficha) {
  await import(new URL("../../kit/voice-casa.js", import.meta.url).href);
  const painel = document.createElement("voice-casa"), itens = controlesDoMorador(ficha), estados = {};
  itens.forEach(({ entidade }, i) => {
    const d = entidade.split(".")[0];
    estados[entidade] = { state: { climate: "cool", cover: "open", media_player: "playing", sensor: "24" }[d] ?? (i % 3 ? "off" : "on"),
      attributes: { climate: { current_temperature: 25, temperature: 23, supported_features: 1, hvac_modes: ["off", "cool"] }, cover: { supported_features: 11 }, media_player: { supported_features: 1408 }, sensor: { unit_of_measurement: "°C" } }[d] ?? {} };
  });
  const mostrar = () => { painel.hass = { connected: true, states: { ...estados }, callService: async (_d, acao, a) => {
    for (const id of [a.entity_id].flat()) {
      const e = estados[id];
      estados[id] = { ...e, state: acao === "set_hvac_mode" ? a.hvac_mode : { turn_on: "on", turn_off: "off", open_cover: "open", close_cover: "closed" }[acao] ?? e.state, attributes: { ...e.attributes, ...(a.temperature ? { temperature: a.temperature } : {}) } };
    }
    mostrar();
  } }; };
  painel.setConfig({ titulo, itens });
  mostrar();
  return painel;
}

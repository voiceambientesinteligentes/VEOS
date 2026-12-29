// Guia do cliente: abre com o código que vem depois do # do link (essa parte do endereço não sai do aparelho na navegação).
import { SUPABASE_ANON_KEY, SUPABASE_URL } from "../js/config.js";
import { guiaInterativo } from "../js/ui/guia_casa.js";
import { h } from "../js/ui/dom.js";

const alvo = document.getElementById("guia"), pdf = document.getElementById("pdf");
const ajuda = () => h("p", { class: "aviso", role: "status" }, "Este link não abre mais. ", h("a", { href: "https://wa.me/554730561121" }, "Peça outro à VOICE"), ".");
const semRede = () => { const b = h("button", { class: "pdf", type: "button" }, "Tentar de novo"); b.addEventListener("click", abrir); return h("div", { class: "aviso", role: "status" }, h("p", null, "Não consegui abrir agora. Confira a internet."), b); };
async function abrir() {
  const codigo = decodeURIComponent(location.hash.slice(1));
  if (!/^[A-Za-z0-9_-]{40,60}$/.test(codigo)) return alvo.replaceChildren(ajuda());
  try {
    const r = await fetch(`${SUPABASE_URL}/functions/v1/api/guia-da-casa`, { method: "POST", headers: { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${SUPABASE_ANON_KEY}`, "Content-Type": "application/json" }, body: JSON.stringify({ codigo }) });
    if (r.status === 404) return alvo.replaceChildren(ajuda());
    if (!r.ok) throw new Error(String(r.status));
    const { guia, fundo } = await r.json();
    document.title = `${guia.titulo || "Guia da casa"} · VOICE`;
    alvo.replaceChildren(guiaInterativo(guia, { fundo }));
    pdf.hidden = false;
  } catch { alvo.replaceChildren(semRede()); }
}
pdf.addEventListener("click", () => print());
addEventListener("hashchange", abrir);
abrir();

// Worker do Cloudflare em agendar.voiceambientesinteligentes.com: mostra os formularios publicados pelo VEOS.
const ORIGEM = "https://voiceambientesinteligentes.github.io";
const ATALHOS = { "/": "/VEOS/agendar/passos/", "/formulario": "/VEOS/agendar/", "/robots.txt": "/VEOS/agendar/seo/robots.txt", "/sitemap.xml": "/VEOS/agendar/seo/sitemap.xml", "/llms.txt": "/VEOS/agendar/seo/llms.txt" };
const LIBERADO = /^\/VEOS\/(agendar\/|planta\/|email\/|css\/|js\/config\.js$|privacidade\.html$|favicon\.svg$)/;
export default {
  async fetch(pedido) {
    const caminho = new URL(pedido.url).pathname;
    const alvo = ATALHOS[caminho] || caminho;
    if (!LIBERADO.test(alvo)) return Response.redirect(new URL("/", pedido.url), 302);
    return fetch(ORIGEM + alvo);
  },
};

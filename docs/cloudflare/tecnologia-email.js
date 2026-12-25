// REPASSE DA CLOUDFLARE para a caixa tecnologia@voiceambientesinteligentes.com (Worker "tecnologia-email", plano grátis).
// Fica em Cloudflare > Workers & Pages; a regra de e-mail tecnologia@ aponta para ele. Não tem segredo: quem decide o que
// entra é a função "correio" do VEOS, pela assinatura do e-mail. Se o VEOS recusar ou estiver fora do ar, o e-mail vai
// para o Gmail da VOICE, então nada se perde. No painel da Cloudflare, RESERVA é o endereço do Gmail da VOICE.
const CORREIO = "https://vkrwxvnfstvriibjwuvw.supabase.co/functions/v1/correio";
const RESERVA = "<gmail da VOICE>";

export default {
  async email(message) {
    let guardado = false;
    try {
      const inteiro = await new Response(message.raw).arrayBuffer();
      const r = await fetch(CORREIO, { method: "POST", headers: { "Content-Type": "message/rfc822" }, body: inteiro });
      guardado = r.status === 200;
      if (!guardado) console.log("VEOS respondeu", r.status);
    } catch (e) {
      console.log("VEOS fora do ar", String(e));
    }
    if (!guardado) await message.forward(RESERVA);
  },
};

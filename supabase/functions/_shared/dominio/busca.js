// GERADO por scripts/gerar-catalogo.mjs a partir de apps/web/js/domain/busca.js - nao editar a mao.
// Busca global (Ctrl+K): normaliza texto (sem acento, minusculo) e pontua resultados.
// Todas as palavras precisam aparecer; comeco de palavra e titulo pesam mais.

export const normalizar = (t) => String(t ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/([a-z0-9])-(?=[a-z0-9])/g, "$1"); // "e-mail" = "email"

export function pontuar(consulta, item) {
  const termos = normalizar(consulta).split(/\s+/).filter(Boolean).map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w)); // plural: emails = email
  if (!termos.length) return 0;
  const titulo = normalizar(item.titulo), extra = normalizar(item.extra ?? "");
  let p = 0;
  for (const t of termos) {
    if (titulo.startsWith(t)) p += 6;
    else if (new RegExp(`(^|[^a-z0-9])${t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}`).test(titulo)) p += 4;
    else if (titulo.includes(t)) p += 2;
    else if (extra.includes(t)) p += 1;
    else return 0;
  }
  return p;
}

export function buscar(consulta, itens, limite = 12) {
  return itens.map((i) => [pontuar(consulta, i), i]).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0] || a[1].titulo.length - b[1].titulo.length).slice(0, limite).map(([, i]) => i);
}

// Linguagem natural ("prepare uma campanha para arquitetos"): ignora palavras vazias e pontua as
// palavras relevantes encontradas (no titulo valem mais). Usada quando a busca exata nao acha nada.
const VAZIAS = new Set("a o as os um uma uns umas de da do das dos em no na nos nas para pra por com sem que e ou me te se eu voce faca faz fazer prepare preparar quero queria preciso gostaria crie criar monte montar ajuda ajude como qual quais sobre mais isso este esta esse essa nosso nossa empresa voice gente coisa coisas todo toda".split(" "));
const radical = (w0) => { const w = w0.replace(/oes$|aes$/, "ao").replace(/ais$/, "al").replace(/eis$/, "el"); return w.length > 6 ? w.slice(0, 6) : w.replace(/s$/, ""); }; // reunioes ~ reuniao, contratar ~ contratacao
export function buscarSolto(consulta, itens, limite = 3) {
  const termos = [...new Set(normalizar(consulta).split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !VAZIAS.has(w)).map(radical))];
  if (!termos.length) return [];
  return itens.map((i) => {
    const t = normalizar(i.titulo), x = normalizar(i.extra ?? "");
    let p = 0, noTitulo = 0;
    for (const w of termos) { if (t.includes(w)) { p += 3; noTitulo++; } else if (x.includes(w)) p += 1; }
    return [noTitulo || p >= 2 ? p : 0, i];
  }).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0]).slice(0, limite).map(([, i]) => i);
}

// ---------------------------------------------------------------- busca inteligente (aceita erro de escrita)
/** Distancia de edicao (com troca de letras vizinhas = 1 erro: emial/email). Para cedo quando passa de `max`. */
export function distancia(a, b, max = 2) {
  if (Math.abs(a.length - b.length) > max) return max + 1;
  let ant2 = null, ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const at = [i];
    let menor = i;
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(ant[j] + 1, at[j - 1] + 1, ant[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (ant2 && i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, ant2[j - 2] + 1);
      at[j] = v;
      if (v < menor) menor = v;
    }
    if (menor > max) return max + 1;
    ant2 = ant;
    ant = at;
  }
  return ant[b.length];
}

const tolerancia = (w) => (w.length >= 8 ? 2 : w.length >= 5 ? 1 : 0); // palavra curta nao aceita erro (evita falso positivo)

/**
 * Busca que perdoa erro de digitacao ("emial", "orcameto", "clinte", "alexsa") e plural. Cada palavra digitada precisa casar com
 * alguma palavra do titulo (peso maior) ou das palavras-chave, exata, por prefixo ou com ate 1-2 letras erradas.
 */
export function buscarAproximado(consulta, itens, limite = 8) {
  const termos = normalizar(consulta).split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !VAZIAS.has(w)).map((w) => (w.length > 4 && /[^s]s$/.test(w) ? w.slice(0, -1) : w));
  if (!termos.length) return [];
  const palavrasDe = (t) => [...new Set(normalizar(t).split(/[^a-z0-9]+/).filter(Boolean))];
  return itens.map((i) => {
    const pt = palavrasDe(i.titulo), px = palavrasDe(i.extra ?? "");
    let total = 0;
    for (const w of termos) {
      let melhor = 0;
      for (const [lista, peso] of [[pt, 3], [px, 1]]) {
        for (const p of lista) {
          if (p === w || p.startsWith(w) && w.length > 2) melhor = Math.max(melhor, peso * 2);
          else if (w.length > 3 && p.includes(w)) melhor = Math.max(melhor, peso);
          else if (distancia(w, p, tolerancia(w)) <= tolerancia(w) && tolerancia(w) > 0) melhor = Math.max(melhor, peso);
        }
      }
      if (!melhor) return [0, i];
      total += melhor;
    }
    return [total, i];
  }).filter(([p]) => p > 0).sort((a, b) => b[0] - a[0] || Number(b[1].tipo === "Fazer") - Number(a[1].tipo === "Fazer") || a[1].titulo.length - b[1].titulo.length).slice(0, limite).map(([, i]) => i); // empate: a acao ("Fazer") antes da tela
}

/** Exata -> com erro de escrita -> palavras soltas (linguagem natural). */
export function buscarInteligente(consulta, itens, limite = 8) {
  const exato = buscar(consulta, itens, limite);
  if (exato.length) return exato;
  const aprox = buscarAproximado(consulta, itens, limite);
  if (aprox.length) return aprox;
  return buscarSolto(consulta, itens, Math.min(limite, 6));
}

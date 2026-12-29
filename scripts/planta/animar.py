"""Monta as peças da planta 3D a partir das camadas de luz de tracar.mjs.

Uso: python scripts/planta/animar.py <pasta das camadas> <destino> [voz] [dutos] [web] [fotos]
  voz, dutos  GIF do e-mail (600 de largura). O 1º quadro vale sozinho: o Outlook para Windows só mostra ele.
  web         texturas da planta que responde ao toque (js/ui/planta_viva.js) e a foto parada da proposta
  fotos       detalhes quadrados dos cartões (pastas <camadas>_sala, _cozinha...)
"""
import json, struct, sys
from pathlib import Path
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from PIL.GifImagePlugin import getdata

FUNDO = (8, 8, 8)  # o preto do topo do e-mail (COR.escuro em email_visual.js): a imagem some dentro dele
AZUL, CLARO, OURO = (47, 168, 213), (150, 219, 245), (255, 196, 120)
FONTE = lambda t, b=False: ImageFont.truetype("C:/Windows/Fonts/" + ("seguisb.ttf" if b else "segoeui.ttf"), t)
TODAS = ["suite", "banho", "quarto", "escritorio", "sala", "cozinha", "varanda"]
ACESA = {"noite": .8, "suite": .40, "banho": .36, "quarto": .40, "escritorio": .42, "sala": .42, "cozinha": .38, "varanda": .45}
CENAS = {
    "cheguei": ACESA,
    "cinema": {"noite": .62, "tv": 1.0, "sala": .05, "varanda": .14},
    "noite": {"noite": .62, "suite": .15},
    "dia": {"noite": .2, "dia": .40, "cozinha": .05, "sala": .05},
}


class Camadas:
    def __init__(self, pasta):
        self.pasta = Path(pasta); m = json.loads((self.pasta / "medida.json").read_text()); self.w, self.h = m["w"], m["h"]
        self.pontos = json.loads((self.pasta / "pontos.json").read_text()); self.memo = {}
    def __getitem__(self, n):
        if n not in self.memo:
            x = limpar(np.fromfile(self.pasta / f"{n}.f32", np.float32).reshape(self.h, self.w, 3))
            self.memo[n] = x * (1 - .93 * fora(x)) if n == "dia" else x
        return self.memo[n]
    def tem(self, n): return (self.pasta / f"{n}.f32").exists()
    def soma(self, pesos):
        x = np.zeros((self.h, self.w, 3), np.float32)
        for n, p in pesos.items():
            if p > 0.002: x += self[n] * p
        return x


def limpar(x):
    """Tira o ponto de luz solto que sobra do cálculo (mais claro que toda a vizinhança)."""
    lum = x.sum(2); viz = np.stack([np.roll(lum, (a, b), (0, 1)) for a in (-1, 0, 1) for b in (-1, 0, 1) if a or b]); teto = np.sort(viz, 0)[-2] * 1.15 + 1e-4
    return x * np.minimum(1, teto / np.maximum(lum, 1e-6))[..., None]


def fora(x):
    """O chão em volta do apartamento (0 a 1). De dia ele clarearia e a planta viraria um quadro cinza no meio da página preta."""
    c = Image.fromarray((np.clip(tom(x * .4) / 255, 0, 1) * 255).astype(np.uint8)); marca = (255, 0, 255)
    for canto in ((0, 0), (c.width - 1, 0), (0, c.height - 1), (c.width - 1, c.height - 1)): ImageDraw.floodfill(c, canto, marca, thresh=34)
    m = Image.fromarray((np.asarray(c) == marca).all(2).astype(np.uint8) * 255).filter(ImageFilter.MedianFilter(5)).filter(ImageFilter.GaussianBlur(1.6))
    return (np.asarray(m, np.float32) / 255)[..., None]


def tom(x):
    a = (x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)
    return np.clip(a, 0, 1) ** (1 / 2.2) * 255


def vinheta(w, h, borda=.07):
    y, x = np.mgrid[0:h, 0:w]; d = np.minimum(np.minimum(x, w - 1 - x) / w, np.minimum(y, h - 1 - y) / h) / borda
    d = np.clip(d, 0, 1); return (d * d * (3 - 2 * d))[..., None]


def cena(c, pesos, borda=.05):
    im = tom(c.soma(pesos)); v = vinheta(c.w, c.h, borda); return im * v + np.array(FUNDO, np.float32) * (1 - v)


def balao(im, texto, cx, y, ondas=0.0, icone="voz"):
    """Pílula escura com o que a pessoa disse. Desenhada no dobro do tamanho final."""
    f = FONTE(46, True); d = ImageDraw.Draw(im); lt = d.textlength(texto, font=f); w, h = lt + 150, 96; x = cx - w / 2
    d.rounded_rectangle([x, y, x + w, y + h], h / 2, fill=(20, 25, 33), outline=(58, 72, 88), width=2)
    ox, oy = x + 56, y + h / 2
    d.ellipse([ox - 25, oy - 25, ox + 25, oy + 25], outline=AZUL, width=7)
    if icone == "voz":
        for k in range(3): a = 8 + 10 * abs(np.sin(ondas * 5 + k * 1.3)); d.rounded_rectangle([ox - 13 + k * 11, oy - a / 2 - 3, ox - 8 + k * 11, oy + a / 2 + 3], 2, fill=CLARO)
    else: d.ellipse([ox - 8, oy - 8, ox + 8, oy + 8], fill=CLARO)
    d.text((x + 104, oy - 2), texto, font=f, fill=(240, 244, 248), anchor="lm")


def aneis(im, p, fase):
    cam = Image.new("RGBA", im.size); d = ImageDraw.Draw(cam)
    d.ellipse([p[0] - 9, p[1] - 6, p[0] + 9, p[1] + 6], outline=CLARO + (255,), width=4)
    if fase > 0:
        for k in range(3):
            r = (fase - k * .22) * 120
            if 6 < r: d.ellipse([p[0] - r, p[1] - r * .8, p[0] + r, p[1] + r * .8], outline=AZUL + (int(max(0, 230 * (1 - r / 130))),), width=4)
    im.paste(cam, (0, 0), cam)


def gif(quadros, destino, cores=200, folga=9):
    """GIF pequeno: uma paleta só, pontilhado fixo (não treme) e cada quadro grava apenas o que mudou."""
    # paleta pelas cores que existem, não pela área: senão o escuro do fundo leva tudo e o verde das plantas some
    px = np.concatenate([np.asarray(q, np.uint8)[::2, ::2].reshape(-1, 3) for q, _ in quadros[::max(1, len(quadros) // 14)]])
    chave, onde, conta = np.unique((px >> 2).astype(np.int64) @ np.array([4096, 64, 1]), return_index=True, return_counts=True); amostra = np.repeat(px[onde], np.maximum(1, (conta ** .42).astype(int)), 0)
    lado = int(len(amostra) ** .5); pal = Image.fromarray(amostra[: lado * lado].reshape(lado, lado, 3)).quantize(cores, Image.Quantize.MEDIANCUT, kmeans=2)
    p = np.array(pal.getpalette()[: cores * 3]).reshape(-1, 3); n = len(p); base = np.zeros((256, 3), np.uint8); base[:n] = p; vazio = 255
    bayer = np.array([[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]]) / 16 - .47
    h, w = np.asarray(quadros[0][0]).shape[:2]; pont = np.tile(bayer, (h // 4 + 1, w // 4 + 1))[:h, :w, None] * 6
    guia = Image.new("P", (1, 1)); guia.putpalette(base[:n].tobytes() + bytes(base[n - 1]) * (256 - n))
    tela = None; saida = [b"GIF89a", struct.pack("<HHBBB", w, h, 0xF7, 0, 0), base.tobytes(), b"\x21\xFF\x0BNETSCAPE2.0\x03\x01\x00\x00\x00"]
    for q, ms in quadros:
        px = np.clip(np.asarray(q, np.float32) + pont, 0, 255).astype(np.uint8); ind = np.minimum(np.asarray(Image.fromarray(px).quantize(palette=guia, dither=Image.Dither.NONE)), n - 1).copy(); x0 = y0 = 0
        if tela is not None:
            igual = np.abs(base[ind].astype(int) - base[tela].astype(int)).max(2) <= folga; novo = np.where(igual, tela, ind); muda = novo != tela
            if not muda.any(): saida.append(None); continue
            ys, xs = np.where(muda); y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1; tela = novo; ind = np.where(muda, novo, vazio)[y0:y1, x0:x1]
        else: tela = ind
        im = Image.fromarray(ind.astype(np.uint8), "P"); im.putpalette(base.tobytes())
        saida.append(b"\x21\xF9\x04" + struct.pack("<BHBB", 0x04 | (1 if ind is not tela else 0), round(ms / 10), vazio, 0)); saida += getdata(im, (int(x0), int(y0)))
    saida.append(b"\x3B"); Path(destino).write_bytes(b"".join(s for s in saida if s)); print(f"{destino}: {Path(destino).stat().st_size / 1024:.0f} KB, {len(quadros)} quadros, {w}x{h}")


def reduzir(im): return im.resize((im.width // 2, im.height // 2), Image.Resampling.LANCZOS)


def misturar(a, b, t): return {k: a.get(k, 0) * (1 - t) + b.get(k, 0) * t for k in {*a, *b}}


def gif_voz(c, destino):
    alto, eco = c.h + 96, [c.pontos["echo"][0] * c.w, c.pontos["echo"][1] * c.h]
    def quadro(pesos, texto, onda=0., fase=0.):
        im = Image.new("RGB", (c.w, alto), FUNDO); im.paste(Image.fromarray(cena(c, pesos).astype(np.uint8)), (0, 0)); aneis(im, eco, fase); balao(im, texto, c.w / 2, alto - 116, onda); return reduzir(im)
    ordem = {"cinema": ["escritorio", "quarto", "banho", "suite", "cozinha", "varanda", "sala"], "noite": ["tv", "varanda", "sala", "suite"], "cheguei": ["varanda", "cozinha", "sala", "escritorio", "quarto", "banho", "suite"]}
    q = [(quadro(CENAS["cheguei"], "Alexa, cheguei"), 2000)]; antes = "cheguei"
    for nome, fala in (("cinema", "Alexa, cinema"), ("noite", "Alexa, boa noite"), ("dia", "Alexa, bom dia"), ("cheguei", "Alexa, cheguei")):
        a, b = CENAS[antes], CENAS[nome]
        for i in range(3): q.append((quadro(a, fala, i + 1, .35 + i * .3), 130))
        if nome == "dia" or antes == "dia":
            for t in (.2, .5, .8): q.append((quadro(misturar(a, b, t), fala), 90))
        else:
            agora = dict(a)
            for k in ordem[nome]:  # um ambiente de cada vez, como a casa faz de verdade
                agora[k] = b.get(k, 0); q.append((quadro(agora, fala), 110))
        q.append((quadro(b, fala), 1900)); antes = nome
    gif(q[:-1] + [(q[-1][0], 400)], destino)


REDES = [["rackpe", "c1", "c2", "t_sala", "c7", "t_tv"], ["c2", "c4", "t_suite"], ["c1", "c5", "t_quarto"], ["c1", "c6", "t_escritorio"], ["c6", "c3", "t_cozinha"], ["c7", "t_varanda"]]


def dutos(im, c, t, brilho=1.0):
    """Os eletrodutos saindo do rack: t de 0 a 1 é quanto do caminho já apareceu."""
    P = lambda k: (c.pontos[k][0] * c.w, c.pontos[k][1] * c.h); cam = Image.new("RGBA", im.size); d = ImageDraw.Draw(cam)
    dist = {"rackpe": 0.0}
    for r in REDES:
        for a, b in zip(r, r[1:]):
            A, B = P(a), P(b); n = float(np.hypot(B[0] - A[0], B[1] - A[1])); dist.setdefault(b, dist[a] + n)
    total = max(dist.values()) * t
    for r in REDES:
        for a, b in zip(r, r[1:]):
            A, B = P(a), P(b); n = float(np.hypot(B[0] - A[0], B[1] - A[1])); f = min(1, (total - dist[a]) / n)
            if f > 0: d.line([A, (A[0] + (B[0] - A[0]) * f, A[1] + (B[1] - A[1]) * f)], fill=AZUL + (int(255 * brilho),), width=9)
    fora = cam.filter(ImageFilter.GaussianBlur(12)); im.paste(fora, (0, 0), fora); im.paste(cam, (0, 0), cam); d = ImageDraw.Draw(im)
    for k in ("t_sala", "t_tv", "t_suite", "t_quarto", "t_escritorio", "t_cozinha", "t_varanda"):
        if dist[k] <= total + 1: x, y = P(k); d.ellipse([x - 15, y - 15, x + 15, y + 15], fill=(12, 18, 26), outline=CLARO, width=6)
    x, y = P("rackpe"); d.ellipse([x - 17, y - 17, x + 17, y + 17], fill=AZUL)


def gif_dutos(c, destino):
    alto = c.h + 96; base = {"noite": 1.0}
    def quadro(pesos, texto, t, brilho=1.):
        im = Image.new("RGB", (c.w, alto), FUNDO); im.paste(Image.fromarray(cena(c, pesos).astype(np.uint8)), (0, 0)); dutos(im, c, t, brilho); balao(im, texto, c.w / 2, alto - 116, icone="ponto"); return reduzir(im)
    pronta = {k: v * (.8 if k != "noite" else 1) for k, v in ACESA.items()}
    q = [(quadro(pronta, "Previsto na planta", 1), 2200), (quadro(base, "Tudo sai do rack", 0), 900)]
    for i in range(1, 13): q.append((quadro(base, "Eletrodutos até cada ponto", i / 12), 110))
    q.append((quadro(base, "Neutro em cada comando", 1), 1700)); agora = dict(base)
    for k in ["varanda", "sala", "cozinha", "escritorio", "quarto", "banho", "suite"]: agora[k] = pronta[k]; q.append((quadro(agora, "Previsto na planta", 1), 130))
    gif(q + [(q[0][0], 400)], destino)


def web(c, destino):
    """Texturas: raiz quadrada da luz (cabe em 8 bits sem degraus); js/ui/planta_viva.js eleva ao quadrado e mistura."""
    d = Path(destino); d.mkdir(parents=True, exist_ok=True); teto = {}
    for n in ["noite", *TODAS, "tv", "dia"]:
        x = c[n]; m = float(np.percentile(x, 99.8)); teto[n] = round(m, 4)
        Image.fromarray((np.sqrt(np.clip(x / m, 0, 1)) * 255 + .5).astype(np.uint8)).save(d / f"{n}.webp", quality=84, method=6)
    json.dump({"w": c.w, "h": c.h, "teto": teto, "pontos": {k: c.pontos[k] for k in ("echo", "rackpe", *TODAS, "tv", "wifi", *(f"t_{x}" for x in ("suite", "quarto", "escritorio", "sala", "tv", "varanda", "cozinha")), *(f"c{i}" for i in range(1, 8)))}, "redes": REDES, "cenas": CENAS}, open(d / "planta.json", "w"), separators=(",", ":"))
    Image.fromarray(cena(c, ACESA).astype(np.uint8)).save(d / "casa.jpg", quality=86, optimize=True, progressive=True)
    print("web:", {f.name: f"{f.stat().st_size // 1024} KB" for f in sorted(d.iterdir())})


FOTOS = {"sala": {"noite": .6, "sala": .40, "varanda": .3, "tv": .25}, "jantar": {"noite": .6, "sala": .42, "cozinha": .2}, "cozinha": {"noite": .6, "cozinha": .40, "sala": .3}, "suite": {"noite": .6, "suite": .42}, "escritorio": {"noite": .6, "escritorio": .42}, "rack": {"noite": 1.6, "cozinha": .16, "sala": .2}}


def fotos(pasta, destino):
    for n, pesos in FOTOS.items():
        p = Path(f"{pasta}_{n}")
        if not p.exists(): continue
        c = Camadas(p); im = Image.fromarray(tom(c.soma({k: v for k, v in pesos.items() if c.tem(k)})).astype(np.uint8)); im.save(Path(destino) / f"foto-{n}.jpg", quality=84, optimize=True, progressive=True); print(f"foto-{n}.jpg", (Path(destino) / f"foto-{n}.jpg").stat().st_size // 1024, "KB")


if __name__ == "__main__":
    pasta, destino, *o_que = sys.argv[1:]; Path(destino).mkdir(parents=True, exist_ok=True); c = Camadas(pasta)
    if "voz" in o_que: gif_voz(c, Path(destino) / "casa-voz.gif")
    if "dutos" in o_que: gif_dutos(c, Path(destino) / "casa-dutos.gif")
    if "web" in o_que: web(c, destino)
    if "fotos" in o_que: fotos(pasta, destino)

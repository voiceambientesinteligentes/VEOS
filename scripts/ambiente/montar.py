"""Monta os arquivos que vão para o site a partir das fotos (revelar.py) e dos quadros da prancha (prancha.mjs).

Uso: python scripts/ambiente/montar.py pranchas <pasta dos quadros> <destino>
     python scripts/ambiente/montar.py anoitece <destino> <nome> <sete quadros .png>   noite pronta (abre e vale sozinha), dia, dois de fim de
                                                                                 tarde, tudo apagado, abajur, banco
     python scripts/ambiente/montar.py foto <destino.jpg|webp> <foto.png> <largura>x<altura> [recorte a partir de x] [qualidade]
"""
import json, sys
from pathlib import Path
from PIL import Image


def cortar(img, larg, alt, x0=None):
    r = larg / alt; w, h = img.size
    if w / h > r: c = round(h * r); x = (w - c) // 2 if x0 is None else x0; img = img.crop((x, 0, x + c, h))
    else: c = round(w / r); y = (h - c) // 2; img = img.crop((0, y, w, y + c))
    return img.resize((larg, alt), Image.LANCZOS)


def gif(destino, quadros, tempos, cores, pontilhado):
    """Uma paleta para a animação toda: cada quadro com a sua faria a cor pular."""
    w, h = quadros[0].size; junto = Image.new("RGB", (w, h * len(quadros)))
    for i, q in enumerate(quadros): junto.paste(q, (0, h * i))
    paleta = junto.resize((w // 2, h * len(quadros) // 2)).quantize(cores, Image.Quantize.MEDIANCUT if pontilhado else Image.Quantize.FASTOCTREE)
    p = [q.quantize(palette=paleta, dither=Image.Dither.FLOYDSTEINBERG if pontilhado else Image.Dither.NONE) for q in quadros]
    p[0].save(destino, save_all=True, append_images=p[1:], duration=tempos, loop=0, optimize=True, disposal=1)
    print(destino, w, h, len(quadros), "quadros", round(Path(destino).stat().st_size / 1024), "KB")


modo, *a = sys.argv[1:]
if modo == "pranchas":
    pasta, destino = Path(a[0]), Path(a[1])
    for nome, quadros in json.loads((pasta / "quadros.json").read_text()).items():
        gif(destino / f"{nome}.gif", [Image.open(pasta / f"{q['nome']}.png").convert("RGB") for q in quadros], [q["ms"] for q in quadros], 48, False)
elif modo == "anoitece":
    destino, nome, *fotos = a; q = [Image.open(f).convert("RGB") for f in fotos]
    gif(Path(destino) / f"{nome}-anoitece.gif", q, [2800, 1600, 300, 300, 650, 450, 450], 232, True)
elif modo == "foto":
    destino, origem, medida, *r = a; larg, alt = map(int, medida.split("x"))
    cortar(Image.open(origem).convert("RGB"), larg, alt, int(r[0]) if r and r[0] != "-" else None).save(destino, quality=int(r[1]) if len(r) > 1 else 84, **({"optimize": True, "progressive": True} if destino.endswith("jpg") else {"method": 6}))
    print(destino, round(Path(destino).stat().st_size / 1024), "KB")

"""Troca do dossiê com o VEOS: sempre a bancada chama a nuvem (nada entra pela internet neste computador).

Endereço e chave abaixo são os PÚBLICOS do site do VEOS. O acesso de verdade é o token da bancada: vale para UMA
instalação, vence em 30 dias, pode ser encerrado pelo VEOS e fica guardado protegido pelo usuário do Windows.
"""
import base64
import ctypes
import hashlib
import json
import os
import platform
import urllib.error
import urllib.request
from pathlib import Path

API = os.environ.get("VOICE_VEOS_API", "https://vkrwxvnfstvriibjwuvw.supabase.co/functions/v1/api").rstrip("/")
CHAVE = os.environ.get("VOICE_VEOS_CHAVE", "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InZrcnd4dm5mc3R2cmlpYmp3dXZ3Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTA3NzQ1MzMsImV4cCI6MjEwNjM1MDUzM30.Xy5ZriNrN5u6lUYOXOMJ1HLcwPTyeoEGKNE3yLWp-B0")
ORIGEM = API.split("/functions/")[0] + "/"
LIMITE = 50 * 1024 * 1024


class Falha(Exception):
    pass


def _dpapi(nome, dados):
    class Bloco(ctypes.Structure):
        _fields_ = [("n", ctypes.c_ulong), ("p", ctypes.POINTER(ctypes.c_char))]
    copia = ctypes.create_string_buffer(dados, len(dados))
    entrada, saida = Bloco(len(dados), ctypes.cast(copia, ctypes.POINTER(ctypes.c_char))), Bloco()
    if not getattr(ctypes.windll.crypt32, nome)(ctypes.byref(entrada), None, None, None, None, 0, ctypes.byref(saida)):
        raise Falha("não foi possível proteger o acesso neste Windows")
    try:
        return ctypes.string_at(saida.p, saida.n)
    finally:
        ctypes.windll.kernel32.LocalFree(saida.p)


def proteger(texto):
    if os.name != "nt":
        return "t:" + texto
    return "w:" + base64.b64encode(_dpapi("CryptProtectData", texto.encode())).decode()


def abrir(guardado):
    if guardado.startswith("w:"):
        return _dpapi("CryptUnprotectData", base64.b64decode(guardado[2:])).decode()
    return guardado[2:]


def chamar(metodo, rota, corpo=None, token=None, chave=None):
    cab = {"apikey": CHAVE, "Authorization": "Bearer " + CHAVE, "Content-Type": "application/json"}
    if token:
        cab["X-Bancada"] = token
    if metodo == "POST":
        cab["Idempotency-Key"] = chave or hashlib.sha256(os.urandom(32)).hexdigest()[:40]
    dados = None if corpo is None else json.dumps(corpo, ensure_ascii=False).encode()
    req = urllib.request.Request(f"{API}/bancada/{rota}", data=dados, headers=cab, method=metodo)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.load(r)
    except urllib.error.HTTPError as e:
        try:
            msg = json.load(e).get("erro", "")
        except ValueError:
            msg = ""
        raise Falha(msg or f"o VEOS respondeu com erro {e.code}") from e
    except (urllib.error.URLError, TimeoutError, OSError, ValueError) as e:
        raise Falha("sem conexão com o VEOS; confira a internet e tente de novo") from e


def _endereco(url):
    # só aceita endereço do próprio armazenamento do VEOS
    if not url.startswith(ORIGEM):
        raise Falha("endereço de arquivo inesperado")
    return url


def parear(codigo):
    return chamar("POST", "parear", {"codigo": codigo, "estacao": platform.node()[:80] or "bancada"})


def enviar_arquivo(token, meta, caminho: Path):
    """Conteúdo que a nuvem já tem não sobe de novo; envio interrompido recomeça daqui sem duplicar."""
    r = chamar("POST", "arquivos", {**meta, "so_bancada": meta["tamanho"] > LIMITE}, token)
    if "url" not in r:
        return
    try:
        with caminho.open("rb") as f:
            req = urllib.request.Request(_endereco(r["url"]), data=f, method="PUT", headers={"Content-Type": meta["mime"], "Content-Length": str(meta["tamanho"])})
            urllib.request.urlopen(req, timeout=600).close()
    except urllib.error.HTTPError as e:
        # o conteúdo já tinha chegado numa tentativa anterior: segue para a conferência
        if e.code not in (400, 409):
            raise Falha("o armazenamento recusou o arquivo " + meta["nome"]) from e
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise Falha("a conexão caiu ao enviar " + meta["nome"]) from e
    chamar("POST", "arquivos/confirmar", meta, token)


def baixar_arquivo(token, arq, pasta: Path):
    destino = pasta / arq["sha256"]
    if destino.exists():
        return
    r = chamar("POST", "arquivos/link", {"tipo": arq["tipo"], "sha256": arq["sha256"]}, token)
    h, parcial = hashlib.sha256(), destino.with_suffix(".parcial")
    try:
        with urllib.request.urlopen(_endereco(r["url"]), timeout=600) as origem, parcial.open("wb") as f:
            while bloco := origem.read(1024 * 1024):
                h.update(bloco)
                f.write(bloco)
        if h.hexdigest() != arq["sha256"]:
            raise Falha("o arquivo chegou diferente do original: " + arq["nome"])
        os.replace(parcial, destino)
    except (urllib.error.URLError, TimeoutError, OSError) as e:
        raise Falha("a conexão caiu ao baixar " + arq["nome"]) from e
    finally:
        parcial.unlink(missing_ok=True)

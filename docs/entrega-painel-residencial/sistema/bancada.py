from pathlib import Path
import hashlib
import io
import json
import mimetypes
import os
import re
import secrets
import sqlite3
import tempfile
import uuid
import zipfile
from contextlib import contextmanager
from datetime import date
import nuvem
from flask import Flask, abort, redirect, render_template, request, send_file, session, url_for

ROOT = Path(__file__).resolve().parent
DATA = Path(os.environ.get("VOICE_BANCADA", Path.home() / "VOICE-Bancada"))
DATA.mkdir(parents=True, exist_ok=True)
FILES = DATA / "arquivos"
FILES.mkdir(exist_ok=True)
app = Flask(__name__)
app.secret_key = secrets.token_bytes(32)
app.config.update(TRUSTED_HOSTS=["localhost", "127.0.0.1"], MAX_CONTENT_LENGTH=2*1024**3,
                  SESSION_COOKIE_SAMESITE="Strict", SESSION_COOKIE_HTTPONLY=True)
# mesmas listas do VEOS (gerado por scripts/gerar-etapas-bancada.mjs)
CATALOGO = json.loads((ROOT / "etapas.json").read_text(encoding="utf-8"))
MODES, STAGES, KINDS, PASSOS = CATALOGO["modos"], CATALOGO["etapas"], CATALOGO["tipos"], CATALOGO["passos"]
VERSAO = CATALOGO["versao_painel"]
FIELDS = ("nome","ambiente","entidade","modelo","ponto","orc_item","funcao","teste","planta","x","y")
EXTRAS = ("uid","identificador","local","situacao","testado_em")
# o que o painel do morador sabe mostrar; a ficha aceita qualquer entidade da central (portão, script...), o backup precisa do par
DOMAINS = {"light", "switch", "climate", "cover", "media_player", "sensor", "binary_sensor"}

@contextmanager
def database():
    conn = sqlite3.connect(DATA / "bancada.sqlite", timeout=15)
    conn.row_factory = sqlite3.Row
    try:
        with conn:
            yield conn
    finally:
        conn.close()

with database() as db:
    db.executescript("""
    CREATE TABLE IF NOT EXISTS projetos(id TEXT PRIMARY KEY, dados TEXT NOT NULL, versao INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS anexos(id TEXT PRIMARY KEY, projeto TEXT, tipo TEXT, nome TEXT, hash TEXT, tamanho INTEGER, data TEXT DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE IF NOT EXISTS historico(projeto TEXT, data TEXT DEFAULT CURRENT_TIMESTAMP, evento TEXT, snapshot TEXT);
    CREATE TABLE IF NOT EXISTS vinculos(projeto TEXT PRIMARY KEY, instalacao TEXT NOT NULL UNIQUE, codigo TEXT, token TEXT NOT NULL,
      revisao INTEGER, versao INTEGER, sincronizado TEXT, erro TEXT);
    """)

@app.before_request
def csrf():
    session.setdefault("csrf", secrets.token_urlsafe(32))
    if request.method == "POST" and request.form.get("csrf") != session["csrf"]:
        abort(403)

def ficha(pid):
    with database() as db:
        row = db.execute("SELECT * FROM projetos WHERE id=?", (pid,)).fetchone()
    if not row:
        abort(404)
    data = json.loads(row["dados"])
    data.setdefault("passos", {})
    for i in data["itens"]:
        for k in EXTRAS:
            i.setdefault(k, "")
        i["uid"] = i["uid"] or uuid.uuid4().hex[:13]
    return data, row["versao"]

def vinculo(pid):
    with database() as db:
        return db.execute("SELECT * FROM vinculos WHERE projeto=?", (pid,)).fetchone()

@app.get("/")
def inicio():
    with database() as db:
        rows = db.execute("SELECT * FROM projetos ORDER BY rowid DESC").fetchall()
    return render_template("inicio.html", projetos=[(r["id"], json.loads(r["dados"])) for r in rows], modos=MODES)

@app.post("/novo")
def novo():
    data = {k:request.form.get(k,"").strip() for k in ("cliente","imovel","modo","os")}
    if not data["cliente"] or not data["imovel"] or data["modo"] not in MODES:
        abort(400)
    pid = uuid.uuid4().hex
    data.update(etapa=STAGES[0], itens=[], notas="", orcamento="", rede="", passos={})
    if request.form.get("kit_luzes") == "10":
        for n in range(1,11):
            item = dict.fromkeys(FIELDS+EXTRAS,"")
            item.update(uid=uuid.uuid4().hex[:13], identificador=f"L{n:02d}", nome=f"Luz L{n:02d}", ambiente="Definir ambiente", funcao="Ligar e desligar")
            data["itens"].append(item)
    with database() as db:
        db.execute("INSERT INTO projetos VALUES(?,?,1)", (pid,json.dumps(data)))
    return redirect(url_for("editar", pid=pid))

@app.get("/projeto/<pid>")
def editar(pid):
    data, version = ficha(pid)
    with database() as db:
        anexos = db.execute("SELECT * FROM anexos WHERE projeto=? ORDER BY rowid DESC",(pid,)).fetchall()
        eventos = db.execute("SELECT data,evento FROM historico WHERE projeto=? ORDER BY rowid DESC",(pid,)).fetchall()
    return render_template("ficha.html", d=data, pid=pid, v=version, etapas=STAGES, modos=MODES, anexos=anexos, eventos=eventos, tipos=KINDS,
                           passos=PASSOS[data["modo"]], fases=CATALOGO["fases"], vinculo=vinculo(pid), controles=controles(data))

@app.post("/projeto/<pid>")
def salvar(pid):
    data, _ = ficha(pid)
    form = request.form
    for key in ("modo","etapa","notas","orcamento","rede","os"):
        data[key] = form.get(key,"").strip()
    if form.get("com_passos"):
        marcados = set(form.getlist("passo"))
        data["passos"] = {p: data["passos"].get(p) or {"em": date.today().isoformat(), "por": "bancada"} for p in marcados}
    if data["modo"] not in MODES or data["etapa"] not in STAGES:
        abort(400)
    fields = FIELDS
    itens = []
    entities = {}
    with database() as db:
        plantas = {r[0] for r in db.execute("SELECT id FROM anexos WHERE projeto=? AND tipo='Planta'",(pid,))}
    extras = {k: form.getlist(k) for k in EXTRAS}
    antigos = {i["uid"]: i for i in data["itens"]}
    for n, row in enumerate(zip(*(form.getlist(k) for k in fields), strict=True)):
        item = dict(zip(fields,(v.strip() for v in row)))
        if not any(item.values()):
            continue
        novos = {k: v[n].strip() for k, v in extras.items() if n < len(v)}
        # campo que o formulário não trouxe continua como estava (ex.: ficha vinda do VEOS)
        item = {**antigos.get(novos.get("uid"), dict.fromkeys(EXTRAS, "")), **novos, **item}
        item["uid"] = item["uid"] or uuid.uuid4().hex[:13]
        ent = item["entidade"]
        if not item["nome"] or not item["ambiente"]:
            abort(400,"Informe nome e ambiente de cada ponto.")
        # repetida só vale para teclas diferentes do mesmo interruptor (mesma regra do VEOS)
        canal, outras = str(item.get("canal") or "").casefold(), entities.setdefault(ent,[])
        if ent and (not re.fullmatch(r"[a-z_]+\.[a-z0-9_]+",ent) or any(not c or not canal or c==canal for c in outras)):
            abort(400,"Entidade incompatível ou repetida.")
        outras.append(canal)
        if item["planta"] and item["planta"] not in plantas:
            abort(400)
        if any(item[k] for k in ("x","y")):
            try:
                valid = item["planta"] and all(0 <= float(item[k]) <= 100 for k in ("x","y"))
            except ValueError:
                valid = False
            if not valid:
                abort(400,"Verifique as coordenadas da planta.")
        itens.append(item)
    data["itens"] = itens
    raw = json.dumps(data,ensure_ascii=False)
    with database() as db:
        changed = db.execute("UPDATE projetos SET dados=?,versao=versao+1 WHERE id=? AND versao=?", (raw,pid,form.get("versao")))
        if not changed.rowcount:
            abort(409,"A ficha mudou em outra janela. Reabra antes de salvar.")
        db.execute("INSERT INTO historico(projeto,evento,snapshot) VALUES(?,?,?)",(pid,"Ficha atualizada · "+data["etapa"],raw))
    return redirect(url_for("editar",pid=pid))

@app.post("/projeto/<pid>/arquivo")
def anexar(pid):
    ficha(pid)
    f = request.files.get("arquivo")
    tipo = request.form.get("tipo")
    if not f or not f.filename or tipo not in KINDS:
        abort(400)
    digest = hashlib.sha256()
    tmp = tempfile.NamedTemporaryFile(dir=FILES,delete=False)
    try:
        with tmp:
            while chunk := f.stream.read(1024*1024):
                digest.update(chunk)
                tmp.write(chunk)
        key = digest.hexdigest()
        size = os.stat(tmp.name).st_size
        os.replace(tmp.name,FILES/key)
        with database() as db:
            db.execute("INSERT INTO anexos(id,projeto,tipo,nome,hash,tamanho) VALUES(?,?,?,?,?,?)",
                       (uuid.uuid4().hex,pid,tipo,Path(f.filename).name,key,size))
    finally:
        Path(tmp.name).unlink(missing_ok=True)
    return redirect(url_for("editar",pid=pid))

@app.get("/projeto/<pid>/arquivo/<aid>")
def arquivo(pid,aid):
    with database() as db:
        r=db.execute("SELECT * FROM anexos WHERE projeto=? AND id=?",(pid,aid)).fetchone()
    if not r: abort(404)
    return send_file(FILES/r["hash"],as_attachment=True,download_name=r["nome"],mimetype="application/octet-stream")

def controles(data):
    """Só nome, ambiente e entidade que o painel sabe mostrar. Na Alexa nativa entram apenas os itens com integração local confirmada."""
    nativa, vistos = data["modo"] == "Alexa nativa", {}
    for i in data["itens"]:
        if i["entidade"].split(".")[0] in DOMAINS and (not nativa or i["local"] in ("sim", True)):
            vistos.setdefault(i["entidade"],{k:i[k] for k in ("nome","ambiente","entidade")})
    return list(vistos.values())

@app.get("/projeto/<pid>/kit.zip")
def kit(pid):
    data,v = ficha(pid)
    controls=controles(data)
    if not controls:
        abort(400,"Cadastre pelo menos uma entidade local confirmada para exportar o painel.")
    config={"type":"custom:voice-casa","titulo":data["imovel"],"itens":controls}
    dashboard={"title":data["imovel"],"views":[{"title":"Casa","path":"casa","type":"panel","cards":[config]}]}
    buffer=io.BytesIO()
    with zipfile.ZipFile(buffer,"w",zipfile.ZIP_DEFLATED) as z:
        z.write(ROOT/"painel/voice-casa.js",f"www/voice-casa/{VERSAO}/voice-casa.js")
        z.write(ROOT.parent/"referencias/Soft_UI_Claro.css",f"www/voice-casa/{VERSAO}/soft.css")
        z.writestr("dashboard.yaml",json.dumps(dashboard,ensure_ascii=False,indent=2))
        z.write(ROOT/"INSTALAR.md","INSTALAR.md")
        z.write(ROOT/"instalar-recursos.ps1","instalar-recursos.ps1")
    buffer.seek(0)
    return send_file(buffer,as_attachment=True,download_name=f"kit-{pid[:8]}-r{v}.zip",mimetype="application/zip")

@app.get("/protocolo")
def protocolo():
    return send_file(ROOT.parent/"PROTOCOLOS_AUTOMACAO_RESIDENCIAL.md",mimetype="text/plain; charset=utf-8")

def planta_info(pid,aid):
    with database() as db:
        r = db.execute("SELECT * FROM anexos WHERE projeto=? AND id=? AND tipo='Planta'",(pid,aid)).fetchone()
    if not r: abort(404)
    with (FILES/r["hash"]).open("rb") as f: prefix=f.read(8)
    mime = "image/png" if prefix==b"\x89PNG\r\n\x1a\n" else "image/jpeg" if prefix.startswith(b"\xff\xd8\xff") else None
    return r,mime

@app.get("/projeto/<pid>/planta/<aid>/imagem")
def imagem_planta(pid,aid):
    r,mime=planta_info(pid,aid)
    if not mime: abort(415)
    response=send_file(FILES/r["hash"],mimetype=mime)
    response.headers["X-Content-Type-Options"]="nosniff"
    response.headers["Content-Security-Policy"]="sandbox; default-src 'none'"
    return response

@app.get("/projeto/<pid>/planta/<aid>")
def planta(pid,aid):
    r,mime=planta_info(pid,aid)
    data,v=ficha(pid)
    pontos=[i for i in data["itens"] if i["planta"]==aid and i["x"] and i["y"]]
    return render_template("planta.html",pid=pid,aid=aid,nome=r["nome"],imagem=mime,pontos=pontos,itens=data["itens"],v=v)

@app.post("/projeto/<pid>/planta/<aid>")
def marcar(pid,aid):
    """Clique na planta: grava a posição de um equipamento."""
    planta_info(pid,aid)
    data,_=ficha(pid)
    item=next((i for i in data["itens"] if i["uid"]==request.form.get("uid")),None)
    try:
        x,y=(round(float(request.form.get(k,"")),2) for k in ("x","y"))
    except ValueError:
        abort(400)
    if not item or not (0<=x<=100 and 0<=y<=100): abort(400)
    item.update(planta=aid,x=str(x),y=str(y))
    gravar(pid,data,request.form.get("versao"),f"Posição na planta · {item['nome']}")
    return redirect(url_for("planta",pid=pid,aid=aid))

def gravar(pid,data,versao,evento):
    raw=json.dumps(data,ensure_ascii=False)
    with database() as db:
        if not db.execute("UPDATE projetos SET dados=?,versao=versao+1 WHERE id=? AND versao=?",(raw,pid,versao)).rowcount:
            abort(409,"A ficha mudou em outra janela. Reabra antes de salvar.")
        db.execute("INSERT INTO historico(projeto,evento,snapshot) VALUES(?,?,?)",(pid,evento,raw))

# ---- VEOS: conectar, enviar e receber -----------------------------------------------------------------------------
@app.get("/conectar")
def conectar():
    codigo=request.args.get("codigo","")
    if not re.fullmatch(r"[A-Za-z0-9_-]{40,60}",codigo): abort(400,"Abra a bancada pelo botão do VEOS.")
    return render_template("conectar.html",codigo=codigo)

@app.post("/conectar")
def confirmar_conexao():
    codigo=request.form.get("codigo","")
    if not re.fullmatch(r"[A-Za-z0-9_-]{40,60}",codigo): abort(400)
    try:
        acesso=nuvem.parear(codigo)
        d=nuvem.chamar("GET","dossie",token=acesso["token"])
    except nuvem.Falha as e:
        return render_template("conectar.html",codigo=None,erro=str(e)),409
    with database() as db:
        ja=db.execute("SELECT projeto FROM vinculos WHERE instalacao=?",(d["instalacao_id"],)).fetchone()
        pid=ja["projeto"] if ja else uuid.uuid4().hex
        if ja:
            db.execute("UPDATE vinculos SET token=?,erro=NULL WHERE projeto=?",(nuvem.proteger(acesso["token"]),pid))
        else:
            base={"cliente":d["cliente"],"imovel":d["imovel"],"os":d["os"],"modo":d["ficha"]["modo"],"etapa":d["ficha"]["etapa"],"itens":[],"notas":"","orcamento":"","rede":"","passos":{}}
            db.execute("INSERT INTO projetos VALUES(?,?,1)",(pid,json.dumps(base,ensure_ascii=False)))
            # revisão 0 = ainda não recebeu nada: a primeira sincronização só traz
            db.execute("INSERT INTO vinculos(projeto,instalacao,codigo,token,revisao,versao) VALUES(?,?,?,?,0,1)",(pid,d["instalacao_id"],d["codigo"],nuvem.proteger(acesso["token"])))
    return sincronizar_com(pid)

def ficha_para_nuvem(pid,data):
    """Só o que a bancada edita. O resto da ficha (backup da casa, ferramenta usada...) não vai: o VEOS mantém como está lá."""
    with database() as db:
        sha={r["id"]:r["hash"] for r in db.execute("SELECT id,hash FROM anexos WHERE projeto=?",(pid,))}
    itens=[{**i,"planta":sha.get(i["planta"],""),"local":i["local"] in ("sim",True)} for i in data["itens"]]
    return {**{k:data.get(k,"") for k in ("modo","etapa","orcamento","rede","notas","responsavel")},"passos":data["passos"],"itens":itens}

def enviar_ficha(token,v,base,corpo):
    chave=hashlib.sha256(json.dumps([v["instalacao"],base,corpo],ensure_ascii=False,sort_keys=True).encode()).hexdigest()[:40]
    return nuvem.chamar("POST","dossie",{"base":base,"ficha":corpo},token,chave)

def sincronizar_com(pid,decisao=None):
    v=vinculo(pid)
    if not v: abort(400,"Conecte esta ficha pelo VEOS primeiro.")
    data,versao=ficha(pid)
    try:
        token=nuvem.abrir(v["token"])
        d=nuvem.chamar("GET","dossie",token=token)
        mudou_aqui, mudou_la = versao!=v["versao"], d["revisao"]!=v["revisao"]
        minha = ficha_para_nuvem(pid,data)
        if mudou_aqui and mudou_la and not decisao and minha!={k:d["ficha"].get(k) for k in minha}:
            return render_template("conflito.html",pid=pid,d=data,v=v,versao=versao,remoto=d)
        # 1) arquivos primeiro: conteúdo igual não viaja de novo, e parar no meio não estraga a ficha
        with database() as db:
            locais=[dict(r) for r in db.execute("SELECT * FROM anexos WHERE projeto=?",(pid,))]
        la={(a["tipo"],a["sha256"]):a for a in d["arquivos"]}
        aqui={(a["tipo"],a["hash"]) for a in locais}
        for a in locais:
            if (a["tipo"],a["hash"]) not in la:
                nuvem.enviar_arquivo(token,{"tipo":a["tipo"],"nome":a["nome"],"sha256":a["hash"],"tamanho":a["tamanho"],"mime":mimetypes.guess_type(a["nome"])[0] or "application/octet-stream"},FILES/a["hash"])
        for (tipo,sha),a in la.items():
            if (tipo,sha) not in aqui and a["na_nuvem"]:
                nuvem.baixar_arquivo(token,a,FILES)
                with database() as db:
                    db.execute("INSERT INTO anexos(id,projeto,tipo,nome,hash,tamanho) VALUES(?,?,?,?,?,?)",(uuid.uuid4().hex,pid,tipo,a["nome"],sha,a["tamanho"]))
        # 2) ficha por último
        revisao=d["revisao"]
        if decisao=="minha" or (mudou_aqui and decisao!="veos" and not mudou_la):
            r=enviar_ficha(token,v,d["revisao"] if decisao else v["revisao"],ficha_para_nuvem(pid,data))
            if r.get("conflito"): raise nuvem.Falha("o VEOS mudou durante o envio; sincronize de novo")
            revisao=r["atual"]
        elif mudou_la or decisao=="veos":
            with database() as db:
                ids={r["hash"]:r["id"] for r in db.execute("SELECT id,hash FROM anexos WHERE projeto=? AND tipo='Planta'",(pid,))}
            nova={**data,**{k:x for k,x in d["ficha"].items() if k!="schema"},"cliente":d["cliente"],"imovel":d["imovel"],"os":d["os"]}
            nova["itens"]=[{**i,"planta":ids.get(i["planta"],""),"local":"sim" if i.get("local") else ""} for i in nova["itens"]]
            gravar(pid,nova,versao,f"Revisão {revisao} recebida do VEOS")
            versao+=1
        with database() as db:
            db.execute("UPDATE vinculos SET revisao=?,versao=?,sincronizado=CURRENT_TIMESTAMP,erro=NULL WHERE projeto=?",(revisao,versao,pid))
    except nuvem.Falha as e:
        with database() as db:
            db.execute("UPDATE vinculos SET erro=? WHERE projeto=?",(str(e),pid))
    return redirect(url_for("editar",pid=pid))

@app.post("/projeto/<pid>/sincronizar")
def sincronizar(pid):
    decisao=request.form.get("decisao")
    return sincronizar_com(pid,decisao if decisao in ("minha","veos") else None)

@app.get("/projeto/<pid>/dossie.json")
def dossie(pid):
    data,version=ficha(pid)
    with database() as db:
        files=[dict(r) for r in db.execute("SELECT id,tipo,nome,hash,tamanho,data FROM anexos WHERE projeto=?",(pid,))]
        events=[dict(r) for r in db.execute("SELECT data,evento FROM historico WHERE projeto=? ORDER BY rowid",(pid,))]
    return {"schema":1,"instalacao_id":pid,"revisao":version,"ficha":data,"arquivos":files,"historico":events}

@app.post("/projeto/<pid>/solicitacao.eml")
def solicitar(pid):
    from email.message import EmailMessage
    from email.policy import SMTP
    data,_=ficha(pid)
    modelo=request.form.get("modelo","").strip()
    funcao=request.form.get("funcao","").strip()
    if not modelo or not funcao: abort(400)
    msg=EmailMessage(policy=SMTP)
    msg["Subject"]=f"VEOS-FUNCAO-NOVA PROTOCOLO {data['os']} · {' '.join(modelo.splitlines())}"
    msg["X-Unsent"]="1"
    msg.set_content(f"VEOS-FUNCAO-NOVA PROTOCOLO (preparado na bancada, sem internet)\nImóvel: {data['imovel']}\nEquipamento: {modelo}\nFunção desejada: {funcao}\nTeste e evidência: {request.form.get('teste','')}\n")
    with database() as db:
        evento=f"Solicitação de protocolo preparada · {modelo} · {funcao}"
        db.execute("INSERT INTO historico(projeto,evento) SELECT ?,? WHERE NOT EXISTS (SELECT 1 FROM historico WHERE projeto=? AND evento=?)",(pid,evento,pid,evento))
    return send_file(io.BytesIO(msg.as_bytes()),as_attachment=True,download_name="solicitacao-protocolo.eml",mimetype="message/rfc822")

@app.get("/demonstracao")
def demonstracao():
    return render_template("demo.html")

@app.get("/painel/<nome>")
def recurso(nome):
    if nome=="voice-casa.js": return send_file(ROOT/"painel"/nome)
    if nome=="soft.css": return send_file(ROOT.parent/"referencias/Soft_UI_Claro.css")
    abort(404)

if __name__ == "__main__":
    from waitress import serve
    porta=int(os.environ.get("VOICE_PORTA","8764"))
    print(f"Bancada VOICE em http://127.0.0.1:{porta}",flush=True)
    serve(app,host="127.0.0.1",port=porta)

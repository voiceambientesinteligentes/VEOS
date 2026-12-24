import io
import os
import tempfile
import unittest
import zipfile
from pathlib import Path

sandbox=tempfile.TemporaryDirectory()
os.environ["VOICE_BANCADA"]=sandbox.name
import hashlib
import json
import nuvem
from bancada import app, FILES, ficha, vinculo

class Fluxo(unittest.TestCase):
    def test_bancada(self):
        c=app.test_client()
        self.assertEqual(c.get("/").status_code,200)
        with c.session_transaction() as s: csrf=s["csrf"]
        def post(url,**data): return c.post(url,data=dict(csrf=csrf,**data))
        r=post("/novo",cliente="TESTE",imovel="Casa",os="OS-1",modo="Zigbee local")
        url=r.location
        self.assertEqual(c.get(url).status_code,200)
        self.assertEqual(c.get(url+"/kit.zip").status_code,400)
        for _ in range(2):
            self.assertEqual(post(url+"/arquivo",tipo="Planta",arquivo=(io.BytesIO(b"planta"),"planta.pdf")).status_code,302)
        self.assertEqual(len([f for f in FILES.iterdir() if f.stat().st_size==6]),1)
        ref=c.get(url+"/dossie.json").json["arquivos"][0]["id"]
        fields=dict(versao="1",modo="Zigbee local",etapa="Em bancada",nome="Lustre",ambiente="Sala",entidade="light.lustre",modelo="Teste",ponto="Teto",orc_item="1",funcao="Luz",teste="OK",planta=ref,x="50",y="60")
        self.assertEqual(post(url,**fields).status_code,302)
        self.assertEqual(post(url,**fields).status_code,409)
        self.assertEqual(c.get(url+"/planta/"+ref).status_code,200)
        kit=zipfile.ZipFile(io.BytesIO(c.get(url+"/kit.zip").data))
        self.assertIn(b"light.lustre",kit.read("dashboard.yaml"))
        self.assertNotIn(b"TESTE",kit.read("dashboard.yaml"))
        self.assertEqual(post(url+"/solicitacao.eml",modelo="TV",funcao="volume").status_code,200)
        self.assertEqual(c.get("/demonstracao").status_code,200)
        self.assertEqual(c.post(url,data=fields).status_code,403)

    def test_modalidades(self):
        c=app.test_client(); c.get("/")
        with c.session_transaction() as s: csrf=s["csrf"]
        url=c.post("/novo",data=dict(csrf=csrf,cliente="TESTE",imovel="Casa Alexa",os="",modo="Alexa nativa",kit_luzes="10")).location
        html=c.get(url).get_data(as_text=True)
        self.assertIn("conta Amazon do titular",html); self.assertNotIn("coordenador Zigbee",html)
        self.assertNotIn("satélite",html.split("Modalidade<select")[0])
        pid=url.rsplit("/",1)[1]; d,_=ficha(pid)
        self.assertEqual([i["identificador"] for i in d["itens"]],[f"L{n:02d}" for n in range(1,11)])
        def campos(local): return dict(csrf=csrf,versao="1" if not local else "2",modo="Alexa nativa",etapa="Planejada",com_passos="1",passo="amz_nomes",uid=d["itens"][0]["uid"],nome="Lustre",ambiente="Sala",entidade="light.lustre",modelo="",ponto="",orc_item="",funcao="",teste="",planta="",x="",y="",local=local,identificador="L01",situacao="",testado_em="")
        c.post(url,data=campos(""))
        self.assertEqual(c.get(url+"/kit.zip").status_code,400)   # Alexa sem integração local: sem painel
        c.post(url,data=campos("sim"))
        kit=zipfile.ZipFile(io.BytesIO(c.get(url+"/kit.zip").data))
        self.assertIn("www/voice-casa/v2/voice-casa.js",kit.namelist())
        self.assertEqual(json.loads(kit.read("dashboard.yaml"))["views"][0]["cards"][0]["itens"],[{"nome":"Lustre","ambiente":"Sala","entidade":"light.lustre"}])
        self.assertIn("amz_nomes",ficha(pid)[0]["passos"])

class Nuvem(unittest.TestCase):
    """VEOS de mentira na memória: conectar, receber, enviar, cair no meio, repetir e resolver conflito."""
    def setUp(self):
        self.planta=b"\x89PNG\r\n\x1a\nplanta"; self.sha=hashlib.sha256(self.planta).hexdigest()
        item={"uid":"abc-123456","nome":"Lustre","ambiente":"Sala","identificador":"L01","entidade":"light.lustre","modelo":"","ponto":"","orc_item":"","funcao":"","teste":"","planta":self.sha,"x":"10","y":"20","situacao":"","testado_em":"","local":True}
        self.rev=1; self.chaves={}; self.envios=[]; self.cair=False
        self.ficha={"schema":2,"modo":"Zigbee local","etapa":"Planejada","orcamento":"","rede":"","notas":"","responsavel":"Ana","passos":{},"itens":[item]}
        self.arquivos=[{"tipo":"Planta","nome":"terreo.png","sha256":self.sha,"tamanho":len(self.planta),"na_nuvem":True}]
        def chamar(metodo,rota,corpo=None,token=None,chave=None):
            if rota=="parear": return {"token":"T"*43,"instalacao_id":"inst-1"}
            self.assertEqual(token,"T"*43)
            if metodo=="GET": return json.loads(json.dumps({"instalacao_id":"inst-1","codigo":"INS-T00001","cliente":"CLI-T1 · TESTE","imovel":"Casa","os":"PED-T1","revisao":self.rev,"ficha":self.ficha,"arquivos":self.arquivos}))
            if chave in self.chaves: return {"atual":self.rev,"repetido":True}
            if corpo["base"]!=self.rev: return {"conflito":True,"atual":self.rev}
            self.rev+=1; self.ficha={"schema":2,**corpo["ficha"]}; self.chaves[chave]=self.rev
            return {"atual":self.rev}
        def enviar(token,meta,caminho):
            if self.cair: raise nuvem.Falha("a conexão caiu")
            self.envios.append(meta["nome"]); self.arquivos.append({**{k:meta[k] for k in ("tipo","nome","sha256","tamanho")},"na_nuvem":True})
        def baixar(token,arq,pasta): (pasta/arq["sha256"]).write_bytes(self.planta)
        self.antes=(nuvem.chamar,nuvem.enviar_arquivo,nuvem.baixar_arquivo)
        nuvem.chamar,nuvem.enviar_arquivo,nuvem.baixar_arquivo=chamar,enviar,baixar
    def tearDown(self): nuvem.chamar,nuvem.enviar_arquivo,nuvem.baixar_arquivo=self.antes
    def test_troca(self):
        self.assertEqual(nuvem.abrir(nuvem.proteger("segredo")),"segredo")
        c=app.test_client(); codigo="C"*43
        self.assertEqual(c.get("/conectar?codigo=curto").status_code,400)
        self.assertEqual(c.get("/conectar?codigo="+codigo).status_code,200)
        with c.session_transaction() as s: csrf=s["csrf"]
        self.assertEqual(c.post("/conectar",data={"codigo":codigo}).status_code,403)
        url=c.post("/conectar",data=dict(csrf=csrf,codigo=codigo)).location
        pid=url.rsplit("/",1)[1]; d,v=ficha(pid); planta=c.get(url+"/dossie.json").json["arquivos"][0]["id"]
        self.assertEqual((d["itens"][0]["planta"],d["itens"][0]["local"],d["responsavel"]),(planta,"sim","Ana"))
        self.assertEqual(c.post("/conectar",data=dict(csrf=csrf,codigo=codigo)).location,url)   # conectar de novo não duplica
        # marca a posição, anexa e perde a conexão no meio
        self.assertEqual(c.post(f"{url}/planta/{planta}",data=dict(csrf=csrf,versao=v,uid="abc-123456",x="33.333",y="44")).status_code,302)
        c.post(url+"/arquivo",data=dict(csrf=csrf,tipo="Backup",arquivo=(io.BytesIO(b"backup"),"casa.tar")))
        self.cair=True; c.post(url+"/sincronizar",data=dict(csrf=csrf))
        self.assertIn("caiu",vinculo(pid)["erro"]); self.assertEqual(self.rev,1)
        self.assertIn("A última transferência parou",c.get(url).get_data(as_text=True))
        self.cair=False
        for _ in range(2): c.post(url+"/sincronizar",data=dict(csrf=csrf))
        self.assertEqual((self.rev,self.envios,vinculo(pid)["revisao"],vinculo(pid)["erro"]),(2,["casa.tar"],2,None))
        self.assertEqual((self.ficha["itens"][0]["planta"],self.ficha["itens"][0]["x"],self.ficha["itens"][0]["local"],self.ficha["responsavel"]),(self.sha,"33.33",True,"Ana"))
        # os dois lados mudam: a pessoa escolhe
        def mexer(x): c.post(f"{url}/planta/{planta}",data=dict(csrf=csrf,versao=ficha(pid)[1],uid="abc-123456",x=x,y="1"))
        mexer("5"); self.rev=3; self.ficha["notas"]="do VEOS"
        self.assertIn("Duas versões",c.post(url+"/sincronizar",data=dict(csrf=csrf)).get_data(as_text=True)); self.assertEqual(self.rev,3)
        c.post(url+"/sincronizar",data=dict(csrf=csrf,decisao="veos")); self.assertEqual(ficha(pid)[0]["notas"],"do VEOS")
        mexer("7"); self.rev=4; self.ficha["notas"]="outra"
        c.post(url+"/sincronizar",data=dict(csrf=csrf,decisao="minha")); self.assertEqual((self.rev,self.ficha["itens"][0]["x"]),(5,"7.0"))
if __name__=="__main__": unittest.main()

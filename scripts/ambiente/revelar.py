"""Revela uma foto a partir das camadas de luz de tracar.mjs: tira o ruído, soma as luzes na força pedida e passa pela curva de filme.

Uso: python scripts/ambiente/revelar.py <pasta> <saida.png> grupo=força[,r,g,b] ... [--exp=1] [--filtro=3] [--grao=1]
  dia     sol=.6 ceu=1.05 --exp=.62
  noite   ceu=.045,.55,.8,1.5 sanca=.95,1,1.06,1.16 abajur=1,1,1.04,1.1 banco=1,1,1.05,1.12 --exp=1.05
"""
import sys, json, os, numpy as np
from PIL import Image
args=[a for a in sys.argv[1:] if not a.startswith('--')]; op={a[2:].split('=')[0]:a.split('=')[1] for a in sys.argv[1:] if a.startswith('--')}
P,out,*gs=args; m=json.load(open(P+'/medida.json')); W,H=m['w'],m['h']
ler=lambda n,c=3: np.fromfile(f'{P}/{n}.f32',np.float32).reshape(H,W,c)
cor=np.clip(ler('cor'),.02,None); nor=ler('nor',4)
def limpar(L,n):
    if n<=0: return L
    I=L/cor; I=np.log1p(np.clip(I,0,40)); N=nor[...,:3]; Z=nor[...,3:]
    # firefly: corta o ponto muito acima dos vizinhos
    viz=np.stack([np.roll(I,(a,b),(0,1)) for a in(-1,0,1) for b in(-1,0,1) if a or b]); I=np.minimum(I,np.sort(viz,0)[-2]*1.05+.01)
    k=[1/16,1/4,3/8,1/4,1/16]; sig=.55
    for e in range(n):
        s=2**e; num=np.zeros_like(I); den=np.zeros((H,W,1),np.float32)
        for a in range(-2,3):
            for b in range(-2,3):
                d=(a*s,b*s); J=np.roll(I,d,(0,1)); w=k[a+2]*k[b+2]*np.exp(-np.sum((np.roll(N,d,(0,1))-N)**2,-1,keepdims=True)/.12-np.abs(np.roll(Z,d,(0,1))-Z)/(.03*s*abs(Z).mean()/4+.004)-np.sum((J-I)**2,-1,keepdims=True)/(sig*sig))
                num+=J*w; den+=w
        I=num/den; sig*=.5
    return np.expm1(I)*cor
F=int(op.get('filtro',3)); S=np.zeros((H,W,3),np.float32)
for g in gs:
    n,v=g.split('='); v=[float(x) for x in v.split(',')]; c=np.array(v[1:] or [1,1,1],np.float32)*v[0]
    cache=f'{P}/{n}.f{F}.npy'
    if os.path.exists(cache) and os.path.getmtime(cache)>os.path.getmtime(f'{P}/{n}.f32'): L=np.load(cache)
    else: L=limpar(ler(n),F).astype(np.float32); np.save(cache,L)
    S+=L*c
S*=float(op.get('exp',1))
# halo da lente
def borr(a,r):
    im=[Image.fromarray(a[...,i]) for i in range(3)]; w=max(1,W//r),max(1,H//r)
    return np.stack([np.asarray(x.resize(w,Image.BOX).resize((W,H),Image.BICUBIC)) for x in im],-1)
br=np.clip(S-1.2,0,6); S=S+.05*borr(br,24)+.03*borr(br,60)
# curva de filme (AgX simplificada pelo ombro de Hable)
def fil(x): A,B,C,D,E,G=.22,.30,.10,.20,.01,.30; return (x*(A*x+C*B)+D*E)/(x*(A*x+B)+D*G)-E/G
Y=S@np.array([.2126,.7152,.0722],np.float32); Yt=fil(Y*2.1)/fil(11.2); R=S*(Yt/np.maximum(Y,1e-5))[...,None]; T=fil(S*2.1)/fil(11.2); R=R*.45+T*.55
sat=float(op.get('sat',1)); l=R@np.array([.2126,.7152,.0722]); R=l[...,None]+(R-l[...,None])*sat
R=np.clip(R,0,1)**(1/2.2); yy,xx=np.mgrid[0:H,0:W]; v=((xx/W-.5)**2+(yy/H-.5)**2); R*=(1-.22*v)[...,None]
R+=np.random.default_rng(3).normal(0,.0045*float(op.get('grao',1)),(H,W,1));  Image.fromarray((np.clip(R,0,1)*255+.5).astype(np.uint8)).save(out,quality=93); print(out,W,H,'media',R.mean().round(3))

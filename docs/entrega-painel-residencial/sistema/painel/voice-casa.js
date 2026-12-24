const base = new URL("./soft.css", import.meta.url);
const types = { light:"Iluminação", switch:"Interruptor", climate:"Climatização", cover:"Persiana", media_player:"Entretenimento", sensor:"Sensor", binary_sensor:"Sensor" };
const labels = { on:"Ligado", off:"Desligado", open:"Aberta", closed:"Fechada", closing:"Fechando", opening:"Abrindo", cool:"Resfriando", heat:"Aquecendo", auto:"Automático", idle:"Em espera", playing:"Reproduzindo", paused:"Pausado" };
function element(tag,text,css){
  const node=document.createElement(tag);
  if(text!==undefined) node.textContent=text;
  if(css) node.className=css;
  return node;
}
class VoiceCasa extends HTMLElement {
  constructor(){
    super();
    this.attachShadow({mode:"open"});
    this.pending=new Set();
    this.error="";
  }
  setConfig(config){
    if(!Array.isArray(config.itens)||!config.itens.length) throw Error("Cadastre os controles do imóvel.");
    this.config=config;
    this.rooms=[...new Set([...(config.ambientes??[]),...config.itens.map(i=>i.ambiente)])];
    this.key="voice-casa:"+config.titulo;
    // volta no ultimo comodo deste aparelho; tablet de parede pode fixar com "ambiente_inicial"
    const last=[this.room,config.ambiente_inicial,this.stored()].find(r=>this.rooms.includes(r));
    this.room=last??this.rooms[0];
    this.render();
  }
  stored(){try{return localStorage.getItem(this.key);}catch{return null;}}
  choose(room){this.room=room;try{localStorage.setItem(this.key,room);}catch{/* navegador sem memoria: segue sem lembrar */}this.render();}
  get offline(){return this.ha?.connected===false;}
  set hass(value){
    const old=this.ha;
    this.ha=value;
    if(!old || old.connected!==value.connected || this.config?.itens.some(i=>old.states[i.entidade]!==value.states[i.entidade])) this.render();
  }
  async command(item,service,args={}){
    const id=item.entidade;
    if(this.pending.has(id)) return;
    this.pending.add(id);
    this.error="";
    this.render();
    try{await this.ha.callService(id.split(".")[0],service,{entity_id:id,...args});this.confirm([item],service);}
    catch{this.error="Falha ao comandar "+item.nome+". Confira a conexão e o estado.";}
    finally{this.pending.delete(id);this.render();}
  }
  // liga/desliga: se o equipamento nao confirmar em 8 s, avisa em vez de fingir que funcionou
  confirm(items,service){
    const wanted={turn_on:"on",turn_off:"off"}[service];
    if(!wanted) return;
    setTimeout(()=>{
      const slow=items.filter(i=>["light","switch"].includes(i.entidade.split(".")[0])&&!this.ha.states[i.entidade]?.attributes?.assumed_state&&this.ha.states[i.entidade]?.state!==wanted);
      if(slow.length){this.error=slow.map(i=>i.nome).join(", ")+" ainda não confirmou o comando.";this.render();}
    },8000);
  }
  async all(items,service){
    const free=items.filter(i=>!this.pending.has(i.entidade));
    if(!free.length) return;
    free.forEach(i=>this.pending.add(i.entidade));this.error="";this.render();
    try{await this.ha.callService("light",service,{entity_id:free.map(i=>i.entidade)});this.confirm(free,service);}
    catch{this.error="Falha ao comandar as luzes de "+this.room+".";}
    finally{free.forEach(i=>this.pending.delete(i.entidade));this.render();}
  }
  card(item){
    const id=item.entidade, domain=id.split(".")[0], state=this.ha.states[id];
    const unavailable=this.offline||!state||["unavailable","unknown"].includes(state.state);
    const attrs=state?.attributes??{}, features=attrs.supported_features??0;
    const card=element("article",undefined,"su-card");
    card.append(element("small",types[domain]),element("h2",item.nome));
    const status=unavailable?"Indisponível":(labels[state.state]??state.state)+(attrs.unit_of_measurement?" "+attrs.unit_of_measurement:"");
    const line=element("p",status+(attrs.assumed_state?" · Estado estimado":""),"status");
    if(!unavailable&&["on","open","playing","cool","heat"].includes(state.state)) card.classList.add("active");
    card.append(line);
    const actions=element("div",undefined,"actions");
    const button=(name,service,args)=>{
      const b=element("button",name,"su-button");
      b.disabled=unavailable||this.pending.has(id);
      b.setAttribute("aria-label",name+" · "+item.nome);
      b.onclick=()=>this.command(item,service,args);
      actions.append(b);
    };
    if(["light","switch"].includes(domain)) button(state?.state==="on"?"Desligar":"Ligar",state?.state==="on"?"turn_off":"turn_on");
    if(domain==="cover"){
      if(features&1) button("Abrir","open_cover");
      if(features&8) button("Parar","stop_cover");
      if(features&2) button("Fechar","close_cover");
    }
    if(domain==="climate"){
      if(attrs.current_temperature!=null) card.append(element("p","Ambiente · "+attrs.current_temperature+"°"));
      if(Number.isFinite(attrs.temperature)&&(features&1)){
        card.append(element("strong","Ajuste · "+attrs.temperature+"°"));
        const step=attrs.target_temp_step||1;
        for(const sign of [-1,1]){
          const t=Number((attrs.temperature+sign*step).toFixed(2));
          if(t>=(attrs.min_temp??-Infinity)&&t<=(attrs.max_temp??Infinity)) button((sign<0?"Diminuir":"Aumentar")+" "+step+"°","set_temperature",{temperature:t});
        }
      }
      for(const mode of attrs.hvac_modes??[]) if(mode!==state?.state) button(labels[mode]??mode,"set_hvac_mode",{hvac_mode:mode});
    }
    if(domain==="media_player"){
      if(state?.state==="off"&&(features&128)) button("Ligar","turn_on");
      if(state?.state!=="off"&&(features&256)) button("Desligar","turn_off");
      if(features&1024){button("Volume −","volume_down"); button("Volume +","volume_up");}
    }
    card.append(actions);
    return card;
  }
  render(){
    if(!this.config||!this.ha)return;
    const root=this.shadowRoot;
    const focused=root.activeElement?.dataset.key;
    if(!root.querySelector("link")){
      const link=element("link");link.rel="stylesheet";link.href=base;
      const css=`
      :host{display:block;color:#252322;background:#e7e5e1;min-height:100%}.soft-ui{padding:clamp(16px,4vw,56px);min-height:calc(100vh - var(--header-height,0px));box-sizing:border-box}
      header{max-width:90rem;margin:auto;padding-bottom:24px;border-bottom:1px solid #c4c1bc}
      header small{letter-spacing:.18em;font-weight:700}h1{margin-top:12px!important}
      .layout{max-width:90rem;margin:28px auto;display:grid;grid-template-columns:minmax(130px,190px) minmax(0,1fr);gap:clamp(20px,3vw,56px)}
      nav,.actions{display:flex;gap:12px;flex-wrap:wrap}nav{align-content:start;flex-direction:column}
      button{overflow-wrap:anywhere;white-space:normal}nav button[aria-pressed=true]{color:#97371f}
      .cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:24px;margin-top:20px}
      .soft-ui article.su-card{grid-column:auto;overflow-wrap:anywhere;padding:24px}article h2{margin-top:10px!important}
      nav button{min-height:48px}.title{display:flex;gap:12px 20px;flex-wrap:wrap;align-items:center;justify-content:space-between}
      .status{margin:6px 0 0;color:#65615d}.active .status{color:#97371f;font-weight:700}.active .status::before{content:"";display:inline-block;width:10px;height:10px;border-radius:50%;background:#fc5939;margin-right:8px}
      [role=alert]{background:#fbe9e3;border-radius:14px;padding:12px 16px;margin:0 0 16px}
      .actions{margin-top:16px}.actions:empty{display:none}button:disabled{opacity:.65}button:focus-visible{outline:3px solid #963c24;outline-offset:3px}
      @media(max-width:700px){.layout{grid-template-columns:minmax(0,1fr);margin-top:20px}nav{flex-direction:row}.soft-ui nav button{padding:8px 16px}.cards{gap:16px}.soft-ui article.su-card{padding:18px 20px}}
      @media(max-width:360px){.soft-ui{padding:14px}}
      @media(max-height:480px){header{padding-bottom:12px}.layout{margin-top:14px}}
      `;
      root.append(link);
      // folha construida: vale tambem em paginas que proibem <style> (politica de seguranca do VEOS); tablet antigo usa a tag
      try{const sheet=new CSSStyleSheet();sheet.replaceSync(css);root.adoptedStyleSheets=[sheet];}
      catch{root.append(element("style",css));}
    }
    const main=element("main",undefined,"soft-ui");
    const header=element("header");header.append(element("small","VOICE  /  CASA"),element("h1",this.config.titulo));
    const layout=element("div",undefined,"layout"), nav=element("nav");nav.ariaLabel="Ambientes";
    for(const room of this.rooms){
      const b=element("button",room,"su-button");b.setAttribute("aria-pressed",String(room===this.room));
      b.onclick=()=>this.choose(room);nav.append(b);
    }
    const content=element("section"), cards=element("div",undefined,"cards"), title=element("div",undefined,"title");
    const items=this.config.itens.filter(i=>i.ambiente===this.room), lights=items.filter(i=>i.entidade.startsWith("light."));
    title.append(element("h2",this.room));
    if(lights.length>1){
      const on=lights.filter(i=>this.ha.states[i.entidade]?.state==="on");
      const b=element("button",on.length?"Apagar luzes ("+on.length+")":"Acender luzes","su-button");
      b.disabled=this.offline||lights.some(i=>this.pending.has(i.entidade));
      b.onclick=()=>on.length?this.all(on,"turn_off"):this.all(lights,"turn_on");
      title.append(b);
    }
    content.append(title);
    for(const item of items) cards.append(this.card(item));
    content.append(items.length?cards:element("p","Nenhum controle neste ambiente."));
    if(this.offline){const off=element("p","Sem conexão com a central. Os comandos voltam sozinhos.");off.setAttribute("role","alert");content.prepend(off);}
    if(this.error){const alert=element("p",this.error);alert.setAttribute("role","alert");content.prepend(alert);}
    layout.append(nav,content);main.append(header,layout);
    main.querySelectorAll("button").forEach((b,i)=>b.dataset.key=String(i));
    root.querySelector("main")?.remove();root.append(main);
    if(focused)root.querySelector('[data-key="'+focused+'"]')?.focus({preventScroll:true});
  }
}
if(!customElements.get("voice-casa"))customElements.define("voice-casa",VoiceCasa);

import { DCLogic } from './dc.jsx';

class Component extends DCLogic {
  LEVELS=[{id:1,depth:350,name:'Nivel 350 m'},{id:2,depth:450,name:'Nivel 450 m'},{id:3,depth:550,name:'Nivel 550 m'}];
  ZONES=this.mkZones();
  mkZones(){const T=[['A','Rampa Principal',40,40,220,130,true,19,62],['B','Galería Norte',295,40,220,130,true,22,70],['C','Galería Este',550,40,220,130,true,24,74],['D','Cámara de Chancado',40,250,220,140,false,26,58],['E','Cámara de Voladura (restringida)',295,250,220,140,false,23,66],['F','Taller y Punto de Control',550,250,220,140,false,21,55]],o=[];this.LEVELS.forEach(L=>T.forEach(a=>o.push({id:L.depth+'-'+a[0],lvl:L.id,depth:L.depth,name:a[1],x:a[2],y:a[3],w:a[4],h:a[5],top:a[6],tmp:a[7]+(L.id-1)*3,hum:a[8]+(L.id-1)*4,restricted:a[0]==='E'})));return o}
  GAS={o2:{n:'O₂',u:'%',d:1},co:{n:'CO',u:'ppm',d:0},h2s:{n:'H₂S',u:'ppm',d:1},lel:{n:'Gas comb.',u:'% LEL',d:0},temp:{n:'Temperatura',u:'°C',d:1},hum:{n:'Humedad',u:'%',d:0},co2:{n:'CO₂',u:'ppm',d:0},no2:{n:'NO₂',u:'ppm',d:1}};
  TYPES={gas:'Concentración elevada de gases',o2:'Oxígeno fuera de rango',sos:'Señal SOS',offline:'Dispositivo desconectado',battery:'Batería baja',sensor:'Fallo de sensor',expo:'Exposición acumulada a gas',immobile:'Inmovilidad prolongada',restricted:'Ingreso a zona restringida',unknown:'Sustancia no identificada (EVACUAR)'};
  PRIO=['Informativa','Advertencia','Crítica'];
  CARGOS=['Operador de perforación','Técnico de ventilación','Electricista','Mecánico de mina','Topógrafo','Operador de scoop','Prevencionista','Supervisor de turno'];
  CONTR=['Shougang Hierro Perú S.A.A. (propio)','Contratista Minera Andina S.A.C. (ficticio)','Servicios Geotécnicos del Sur (ficticio)','Perforaciones Pacífico S.A.C. (ficticio)'];
  BLOOD=['O+','O−','A+','A−','B+','B−','AB+','AB−'];
  COLORS={Azul:'oklch(0.55 0.15 250)',Rojo:'oklch(0.58 0.2 28)','Ámbar':'oklch(0.78 0.15 80)',Verde:'oklch(0.6 0.14 150)',Violeta:'oklch(0.55 0.15 305)',Gris:'oklch(0.55 0.02 255)'};
  OWNERS=['Carlos Mendoza','Lucía Paredes','Jorge Rivas','Ana Quispe'];
  EVT={lectura:'Lectura',ubicacion:'Ubicación',conexion:'Conexión',alerta:'Alerta',sos:'SOS',estado:'Cambio de estado',supervisor:'Acción supervisor'};
  state={mapOpts:false,homeTab:'alerts',guideShow:false,mapMode:null,draft:[],mapRt:true,mapRf:true,mapMgr:false,mapLevel:2,envLevel:2,selTab:'gas',mapF:'all',mapLab:false,zoneMap:null,view:'home',drawer:null,pop:null,toasts:[],bell:false,modal:null,wf:{q:'',zone:'',turno:'',conn:'',est:''},df:{q:'',est:''},af:{q:'',prio:'',status:'',type:''},hf:{type:'',worker:'',device:'',zone:'',prio:'',from:'',to:''},htab:'hist',zoneSel:'450-C',envVar:'co',stVar:'co',period:'week',pf:'',pt:'',repType:'alerts',ob:{owner:'',obs:'',err:''},scn:{worker:'TR-025',zone:'450-C',gas:'co'},simW:20,simD:22};
  timer=null;clock=null;
  db=this.init();

  pad(n){return String(n).padStart(2,'0')}
  tm(ts){const d=new Date(ts);return this.pad(d.getHours())+':'+this.pad(d.getMinutes())+':'+this.pad(d.getSeconds())}
  dt(ts){const d=new Date(ts);return this.pad(d.getDate())+'/'+this.pad(d.getMonth()+1)+' '+this.pad(d.getHours())+':'+this.pad(d.getMinutes())}
  ago(ts){if(!ts)return '—';const s=Math.max(0,Math.round((Date.now()-ts)/1000));return s<60?s+' s':s<3600?Math.floor(s/60)+' min':s<86400?Math.floor(s/3600)+' h':Math.floor(s/86400)+' d'}
  fx(k,x){return x==null?'—':Number(x).toFixed(this.GAS[k].d)}
  zg(id){return this.ZONES.find(z=>z.id===id)}
  zn(id){return this.db.zones.find(z=>z.id===id)}
  wk(id){return this.db.workers.find(w=>w.id===id)}
  dv(id){return this.db.devices.find(d=>d.id===id)}
  wDev(w){return w&&w.deviceId?this.dv(w.deviceId):null}
  can(){return this.db.cfg.role!=='Observador'}
  admin(){return this.db.cfg.role==='Administrador'}
  lv(L){return L<0?{n:L===-2?'No operativo':'Sin comunicación',c:'var(--color-neutral-500)',bg:'var(--color-neutral-200)',fg:'var(--color-neutral-800)',z:'var(--color-neutral-200)'}:L===0?{n:'Normal',c:'oklch(0.62 0.14 150)',bg:'oklch(0.93 0.06 150)',fg:'oklch(0.34 0.09 150)',z:'oklch(0.95 0.04 150)'}:L===1?{n:'Precaución',c:'oklch(0.8 0.16 85)',bg:'oklch(0.94 0.09 90)',fg:'oklch(0.38 0.09 75)',z:'oklch(0.95 0.07 90)'}:{n:'Crítico',c:'var(--color-accent)',bg:'var(--color-accent-100)',fg:'var(--color-accent-800)',z:'var(--color-accent-200)'}}
  pb(p){return p===0?{bg:'var(--color-neutral-200)',fg:'var(--color-neutral-900)',c:'var(--color-neutral-500)'}:this.lv(p)}
  stc(s){return s==='Nueva'?{bg:'var(--color-text)',fg:'var(--color-bg)'}:s==='Reconocida'?{bg:'oklch(0.94 0.09 90)',fg:'oklch(0.38 0.09 75)'}:s==='En atención'?{bg:'var(--color-neutral-300)',fg:'var(--color-neutral-900)'}:{bg:'oklch(0.93 0.06 150)',fg:'oklch(0.34 0.09 150)'}}

  rng(a){return()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}}
  save(){try{localStorage.setItem('minesafe.v2',JSON.stringify(this.db))}catch(e){}}
  init(){try{const s=localStorage.getItem('minesafe.v2');if(s){const d=JSON.parse(s);if(d&&d.v===2){if(!d.routes){d.routes=this.mkRoutes();d.refuges=this.mkRefuges()}return this.migrate(d)}}}catch(e){}return this.seed()}
  mkWorker(i,rnd,pick,zi){
    const NA=['Luis','María','Pedro','Rosa','Julio','Elena','Marco','Carmen','Hugo','Patricia','Víctor','Sofía','Raúl','Diana','Óscar','Gloria','Iván','Teresa','Mario','Nelly','Felipe','Karina'];
    const LA=['Huamán','Quispe','Flores','Torres','Rojas','Mamani','Chávez','Ramos','Vargas','Castillo','Salazar','Medina','Cárdenas','Paredes','Ccori','Soto','Guerra','Lizarraga'];
    const lv=1+(zi%3),zs=this.ZONES.filter(q=>q.lvl===lv),z=zs[Math.floor(zi/3)%6];
    return this.fillWorker({id:'TR-'+String(i).padStart(3,'0'),name:pick(NA)+' '+pick(LA)+' '+pick(LA),cargo:pick(this.CARGOS),turno:['Mañana','Tarde','Noche'][i%3],area:z.id,zone:z.id,lvl:z.lvl,x:z.x+30+rnd()*(z.w-60),y:z.y+40+rnd()*(z.h-70),path:[],sos:false,frozen:false,still:0,authE:!!z.restricted,deviceId:null,hue:Math.floor(rnd()*360),reg:Date.now()})}
  mkDevice(i,bat){return this.fillDevice({id:'IoT-'+String(i).padStart(3,'0'),model:i%2?'MSC-G4 Multigás (simulado)':'MSC-G4 Pro Multigás (simulado)',workerId:null,active:true,battery:bat,comm:true,drain:1,lastTick:0,lastTs:Date.now(),signal:80,sf:{},faults:[],r:null,rts:null,wc:true})}
  seed(){const o=this.seed0();this.migrate(o);return o}
  seed0(){
    const rnd=this.rng(7),pick=l=>l[Math.floor(rnd()*l.length)],now=Date.now();
    const workers=[],devices=[];
    for(let i=0;i<20;i++)workers.push(this.mkWorker(11+i,rnd,pick,i));
    for(let i=0;i<22;i++)devices.push(this.mkDevice(11+i,Math.round(40+rnd()*58)));
    for(let i=0;i<20;i++){workers[i].deviceId=devices[i].id;devices[i].workerId=workers[i].id}
    const zones=this.ZONES.map(z=>({id:z.id,monitored:true,gas:{o2:20.9,co:3+rnd()*2,h2s:.3,lel:.5,co2:600+(z.lvl-1)*900,no2:.1},unk:false,temp:z.tmp,hum:z.hum,target:null}));
    const W={gas:28,o2:6,sos:4,offline:18,battery:20,sensor:8,immobile:6,restricted:10,unknown:3},ZW=Object.fromEntries(this.ZONES.map(z=>[z.id,({A:10,B:22,C:28,D:18,E:14,F:8})[z.id.slice(-1)]*[1,1.3,1.8][z.lvl-1]]));
    const wp=(o)=>{const t=Object.values(o).reduce((a,b)=>a+b,0);let r=rnd()*t;for(const k in o){r-=o[k];if(r<=0)return k}};
    const al=[],ev=[],rd=[];
    for(let i=0;i<70;i++){
      const ts=now-(1+rnd()*29.5)*86400000-rnd()*3600000,type=wp(W),zone=wp(ZW),ws=workers.filter(w=>w.area===zone),w=pick(ws.length?ws:workers);
      const k=type==='gas'?pick(['co','co','h2s','lel']):type==='o2'?'o2':null;
      const pr=type==='gas'?(rnd()<.35?2:1):type==='o2'||type==='sos'||type==='unknown'?2:type==='battery'?(rnd()<.5?0:1):1;
      const ack=ts+(60+rnd()*420)*1000,res=ack+(300+rnd()*2400)*1000,own=pick(this.OWNERS);
      al.push({id:'',ts,type,key:null,gas:k,priority:pr,workerId:w.id,deviceId:w.deviceId,zoneId:zone,desc:this.descSeed(type,k,pr),status:'Resuelta',owner:own,actions:[{ts:ack,by:own,text:'Alerta reconocida'},{ts:res,by:own,text:'Evento atendido y cerrado (dato semilla)'}],ackAt:ack,resolvedAt:res,riskCleared:true,reading:null,seed:true});
    }
    al.sort((a,b)=>a.ts-b.ts);let n=1;
    al.forEach(a=>{a.id='AL-'+String(n++).padStart(4,'0');const o={workerId:a.workerId,deviceId:a.deviceId,zoneId:a.zoneId,prio:a.priority,alertId:a.id};
      ev.push(Object.assign({ts:a.ts,type:a.type==='sos'?'sos':'alerta',text:a.id+' · '+this.TYPES[a.type]+': '+a.desc},o));
      ev.push(Object.assign({ts:a.ackAt,type:'supervisor',text:a.id+' reconocida por '+a.owner},o));
      ev.push(Object.assign({ts:a.resolvedAt,type:'supervisor',text:a.id+' resuelta y cerrada'},o))});
    for(let i=0;i<120;i++){const w=pick(workers),ts=now-rnd()*29*86400000,up=rnd()<.5;
      ev.push({ts,type:up?'conexion':'ubicacion',text:up?(w.deviceId+' conectado a la red'):(w.id+' cambió de zona: '+pick(this.ZONES).id+' → '+pick(this.ZONES).id),workerId:w.id,deviceId:w.deviceId,zoneId:w.area,prio:null})}
    ev.sort((a,b)=>a.ts-b.ts);ev.forEach((e,i)=>e.id=i+1);
    const hist={};
    this.ZONES.forEach((z,zi)=>{for(let h=72;h>=1;h--){const ts=now-h*3600000,s=Math.sin((h+zi*3)/4);
      rd.push({ts,zoneId:z.id,o2:+(20.8+s*.1+rnd()*.1).toFixed(2),co:+(3+s*1.5+rnd()*2+(rnd()<.03?30:0)).toFixed(1),h2s:+(.3+rnd()*.3).toFixed(2),lel:+(.5+rnd()*.8).toFixed(1),co2:+(600+(z.lvl-1)*900+s*80+rnd()*60).toFixed(0),no2:+(.1+rnd()*.1).toFixed(2),temp:+(z.tmp+s*.8).toFixed(1),hum:+(z.hum+s*2).toFixed(0)})}
      hist[z.id]=[]});
    rd.sort((a,b)=>a.ts-b.ts);
    return {v:2,tick:0,sim:{state:'running',speed:1,interval:2000,movement:true,loss:0,drain:1,base:{o2:20.9,co:4},scn:null,scnEnd:0,conn:{n:0,ok:0}},
      cfg:{thr:{o2:{w:19.5,c:18},o2hi:{w:23.5,c:25},co:{w:25,c:50},h2s:{w:5,c:10},lel:{w:10,c:20},co2:{w:5000,c:30000},no2:{w:3,c:10}},battWarn:20,stale:3,immobile:25,sound:true,role:'Supervisor',user:'Carlos Mendoza'},
      routes:this.mkRoutes(),refuges:this.mkRefuges(),workers,devices,zones,hist,alerts:al,events:ev,readings:rd,notifs:[],log:[],seq:{alert:n,event:ev.length+1,notif:1,worker:0}}
  }
  descSeed(type,k,pr){return type==='gas'?this.GAS[k].n+' superó el umbral de '+(pr===2?'nivel crítico':'advertencia')+' (dato semilla)':type==='o2'?'Oxígeno por debajo del rango de simulación (dato semilla)':type==='sos'?'El trabajador activó el botón SOS':type==='offline'?'Dispositivo sin comunicación':type==='battery'?'Batería por debajo del umbral':type==='sensor'?'Sensor sin lectura válida':type==='unknown'?'Sustancia no identificada detectada; se evacuó el nivel (dato semilla)':type==='immobile'?'Sin movimiento detectado durante el periodo configurado':'Ingreso sin autorización a zona restringida'}

  componentDidMount(){this.loop();this.clock=setInterval(()=>this.forceUpdate(),1000);document.addEventListener('keydown',this.esc)}
  componentWillUnmount(){clearTimeout(this.timer);clearInterval(this.clock);document.removeEventListener('keydown',this.esc)}
  esc=(e)=>{if(e.key==='Escape')this.setState({drawer:null,modal:null,bell:false})}
  loop(){clearTimeout(this.timer);const S=this.db.sim;if(S.state==='running')this.timer=setTimeout(()=>{this.tick();this.forceUpdate();this.loop()},S.interval/S.speed)}
  setSim(st){const S=this.db.sim;S.state=st;this.aud('Simulación '+({running:'iniciada o reanudada',paused:'pausada',stopped:'detenida'})[st],'');this.log('Simulación: '+({running:'en ejecución',paused:'en pausa',stopped:'detenida'})[st],'evt');if(st==='stopped')this.ev('estado','Simulación detenida: dispositivos sin comunicación',{});this.loop();this.save();this.forceUpdate()}

  log(text,kind){const L=this.db.log;L.push({t:this.tm(Date.now()),text,kind});if(L.length>90)L.shift()}
  ev(type,text,o){const db=this.db;db.events.push({id:db.seq.event++,ts:Date.now(),type,text,workerId:o.workerId||null,deviceId:o.deviceId||null,zoneId:o.zoneId||null,prio:o.prio==null?null:o.prio,alertId:o.alertId||null});if(db.events.length>2500)db.events.shift();if(type!=='lectura')this.log(text,'evt')}
  toast(text,c,alertId){const id=Math.random();this.setState(s=>({toasts:s.toasts.concat([{id,text,c:c||'var(--color-bg)',go:()=>{this.setState(s2=>({toasts:s2.toasts.filter(x=>x.id!==id)}));if(alertId)this.openAlert(alertId)}}]).slice(-4)}));setTimeout(()=>this.setState(s=>({toasts:s.toasts.filter(x=>x.id!==id)})),7000)}
  beep(){try{const C=window.AudioContext||window.webkitAudioContext;this.ac=this.ac||new C();const o=this.ac.createOscillator(),g=this.ac.createGain();o.type='square';o.frequency.value=880;g.gain.value=.05;o.connect(g);g.connect(this.ac.destination);o.start();o.stop(this.ac.currentTime+.25)}catch(e){}}
  notify(a,text){const db=this.db;const t=text||(this.PRIO[a.priority]+': '+this.TYPES[a.type]+(a.workerId?' · '+a.workerId:'')+' · '+a.zoneId);db.notifs.unshift({id:db.seq.notif++,ts:Date.now(),text:t,alertId:a.id,level:a.priority,read:false});if(db.notifs.length>40)db.notifs.pop();this.toast(t,this.pb(a.priority).c==='var(--color-neutral-500)'?'var(--color-neutral-400)':this.lv(a.priority).c,a.id);if(a.priority===2&&db.cfg.sound)this.beep()}

  conn(d){return this.db.sim.state!=='stopped'&&d.active&&this.db.tick-d.lastTick<this.db.cfg.stale}
  lvl(k,x){if(x==null)return null;{const g=this.gr(k);if(g&&g.active===false)return 0}const t=this.db.cfg.thr;if(k==='o2')return x<t.o2.c||x>t.o2hi.c?2:x<t.o2.w||x>t.o2hi.w?1:0;const q=t[k];return x>=q.c?2:x>=q.w?1:0}
  devSt(d){if(!d.active)return {n:'Fuera de servicio',L:-1};if(!this.conn(d))return {n:'Sin conexión',L:-1};if(Object.keys(d.sf||{}).some(k=>d.sf[k]))return {n:'Fallo de sensor',L:1};if(d.battery<this.db.cfg.battWarn)return {n:'Batería baja',L:1};return {n:'Operativo',L:0}}
  aLv(w){let L=0;this.db.alerts.forEach(a=>{if(a.workerId===w.id&&a.status!=='Resuelta')L=Math.max(L,a.riskCleared&&a.priority===2?1:a.priority)});return L}
  iso(ts){return new Date(ts).toISOString().slice(0,10)}
  fd(s){if(!s)return '—';const p=String(s).split('-');return p.length===3?p[2]+'/'+p[1]+'/'+p[0]:s}
  onSite(w){return !w.status||w.status==='Activo'}
  gr(k){return (this.db.gases||[]).find(g=>g.key===k)}
  admSt(d){if(!d.active)return 'Fuera de servicio';if(d.adm&&d.adm!=='Disponible')return d.adm;return d.workerId?'Asignado':'Disponible'}
  admL(n){return {Disponible:0,Asignado:0,'En mantenimiento':1,'Dañado':2,'Fuera de servicio':-1}[n]}
  aud(action,detail){const db=this.db;db.audit=db.audit||[];db.audit.push({ts:Date.now(),user:db.cfg.user,role:db.cfg.role,action,detail:detail||''});if(db.audit.length>1500)db.audit.shift()}
  fillWorker(w){const n=+String(w.id).slice(3)||1,now=Date.now();
    if(!w.dni)w.dni=String(10000000+(n*7919117)%80000000);
    if(!w.contractor)w.contractor=this.CONTR[n%this.CONTR.length];
    if(!w.entry)w.entry=this.iso(now-(120+(n*53)%1700)*864e5);
    if(!w.status)w.status='Activo';
    if(!w.emerg)w.emerg={name:['Rosa','Juan','Marta','Luis','Elsa','Pablo'][n%6]+' '+['Quispe','Flores','Huamán','Ramos'][n%4]+' (ficticio)',phone:'9'+String(10000000+(n*1234567)%80000000)};
    if(!w.blood)w.blood=this.BLOOD[n%8];
    if(w.allergies==null)w.allergies=n%7===0?'Alergia a la penicilina':'Ninguna registrada';
    if(!w.certs){w.certs=n%3===0?['N1','N2','N3']:['N'+w.lvl,'N'+(w.lvl%3+1)];if(w.authE)w.certs.push('E')}
    if(w.photo===undefined)w.photo=null;
    if(!w.devices)w.devices=[];if(!w.devHist)w.devHist=[];if(!w.expo)w.expo={};if(!w.expoLog)w.expoLog=[];
    return w}
  fillDevice(d){const n=+String(d.id).slice(4)||1,now=Date.now();
    if(!d.qr)d.qr='QR-'+d.id;if(!d.serial)d.serial='SN-MSC-'+(2400000+n*131);
    if(!d.type)d.type='Monitor personal multigás';if(!d.manu)d.manu='Minetech Instruments (ficticio)';
    if(!d.acquired)d.acquired=this.iso(now-(300+(n*41)%700)*864e5);
    if(!d.maintDate)d.maintDate=this.iso(now-((n*17)%120)*864e5);
    if(!d.adm)d.adm='Disponible';if(!d.fw)d.fw='v2.'+(n%4+1)+'.'+(n%7);
    if(!d.sensors)d.sensors=['O₂','CO','H₂S','LEL'];if(d.obs==null)d.obs='';
    if(!d.assigns)d.assigns=[];if(!d.msgs)d.msgs=[];
    if(!d.maint)d.maint=[{ts:new Date(d.acquired).getTime(),text:'Calibración inicial de fábrica'},{ts:new Date(d.maintDate).getTime(),text:'Mantenimiento y calibración periódica'}];
    return d}
  mkGases(d){const T=d.cfg.thr,N='Medido por sensores fijos de zona, no por el monitor personal.';
    const L=[['o2','GAS-O2','Oxígeno','O₂','Gas vital. Se vigila el déficit de oxígeno en el aire de la labor.','%','min',20,'Azul','Alta',''],['co','GAS-CO','Monóxido de carbono','CO','Gas inodoro e incoloro producto de combustión incompleta (explosivos y motores).','ppm','max',20,'Gris','Alta',''],['h2s','GAS-H2S','Sulfuro de hidrógeno','H₂S','Gas tóxico con olor a huevo podrido; puede anular el olfato.','ppm','max',1,'Ámbar','Alta',''],['lel','GAS-LEL','Gas combustible','CH₄ (LEL)','Mezcla inflamable medida como porcentaje del límite inferior de explosividad.','% LEL','max',5,'Rojo','Alta',''],['co2','GAS-CO2','Dióxido de carbono','CO₂','Asfixiante simple; se acumula en labores profundas y poco ventiladas.','ppm','max',5000,'Violeta','Media',N],['no2','GAS-NO2','Dióxido de nitrógeno','NO₂','Gas irritante generado por voladuras y motores diésel.','ppm','max',1,'Verde','Media',N]];
    return L.map(a=>({key:a[0],code:a[1],name:a[2],formula:a[3],desc:a[4],unit:a[5],dir:a[6],limit:a[7],warn:T[a[0]].w,crit:T[a[0]].c,colorName:a[8],color:this.COLORS[a[8]],priority:a[9],active:true,obs:a[10]}))}
  syncThr(d){(d.gases||[]).forEach(g=>{if(g.key&&d.cfg.thr[g.key]){d.cfg.thr[g.key].w=g.warn;d.cfg.thr[g.key].c=g.crit}})}
  migrate(d){d.cfg=d.cfg||{};if(d.cfg.expoMax==null)d.cfg.expoMax=60;d.audit=d.audit||[];if(!d.gases)d.gases=this.mkGases(d);
    d.devices.forEach(x=>this.fillDevice(x));d.workers.forEach(w=>this.fillWorker(w));
    d.workers.forEach(w=>{if(w.deviceId&&!w.devices.includes(w.deviceId))w.devices.push(w.deviceId);w.devices.forEach(did=>{const x=d.devices.find(y=>y.id===did);if(x){x.workerId=x.workerId||w.id;if(!x.assigns.some(a=>!a.to&&a.wid===w.id))x.assigns.push({wid:w.id,from:w.reg||Date.now(),to:null});if(!w.devHist.some(h=>h.did===did&&!h.to))w.devHist.push({did,from:w.reg||Date.now(),to:null})}})});
    if(!d.wx)d.wx=this.mkWx(d);
    this.syncThr(d);return d}
  expUpd(w,d,S){if(d.id!==w.deviceId||!this.onSite(w)||w.evacuated||!d.r)return;w.expo=w.expo||{};const secs=S.interval/1000;['o2','co','h2s','lel'].forEach(k=>{const x=d.r[k],g=this.gr(k);if(x==null||!g||!g.active)return;const over=k==='o2'?x<g.limit:x>g.limit;w.expo[k]=over?(w.expo[k]||0)+secs:Math.max(0,(w.expo[k]||0)-secs);{const wx=(this.db.wx=this.db.wx||{}),kd=this.dk(Date.now()),days=(wx[w.id]=wx[w.id]||{}),day=(days[kd]=days[kd]||{}),hr=secs/3600;let v=day[k];if(!v)v=day[k]=[x,x,0,0];const nh=v[3]+hr;v[0]=(v[0]*v[3]+x*hr)/(nh||1);v[3]=nh;v[1]=k==='o2'?Math.min(v[1],x):Math.max(v[1],x);if(over)v[2]+=secs}})}
  warnDevice(a,d){const txt={sos:'Confirmación de SOS recibida: mantenga la calma, se envía ayuda',expo:'Exposición acumulada: abandone la zona y diríjase a la salida',gas:'Gas por encima del límite: abandone la zona contaminada de inmediato',o2:'Oxígeno insuficiente: abandone la zona contaminada de inmediato'}[a.type];if(!txt)return;d.msgs=d.msgs||[];d.msgs.push({ts:Date.now(),text:txt,alertId:a.id});if(d.msgs.length>30)d.msgs.shift();this.addAct(a,'Sistema','Advertencia enviada al dispositivo '+d.id+' (vibración, sonido y voz): "'+txt+'"');this.ev('alerta','Advertencia enviada a '+d.id+': '+txt,{workerId:a.workerId,deviceId:d.id,zoneId:a.zoneId,prio:a.priority,alertId:a.id})}
  WXC=['Trabajador','Periodo','Gas','Promedio','Pico (mín. en O₂)','Tiempo sobre el límite (min)','Dosis acumulada','Alertas'];
  dk(ts){const d=new Date(ts),p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
  mkWx(d){const rnd=this.rng(99),wx={},now=Date.now(),LM={o2:20,co:20,h2s:1,lel:5};
    d.workers.forEach(w=>{const days={},ent=w.entry||'2000-01-01',wn=+String(w.id).slice(3)||0;
      for(let i=1;i<=365;i++){const k=this.dk(now-i*864e5);if(k<ent||(i+wn)%7===0)continue;
        const f=1+(w.lvl-1)*.35,sp=rnd()<.06,hr=+(7+rnd()*2).toFixed(2),m=sp?3:1;
        const co=(4+rnd()*4)*f*m,h2s=(.2+rnd()*.3)*f*(sp?4:1),lel=(.5+rnd()*1)*f*m,o2=20.9-(w.lvl-1)*.15-rnd()*.25-(sp?.8:0);
        const mk=(avg,peak,key)=>{const over=(key==='o2'?peak<LM[key]:peak>LM[key])?Math.round(rnd()*(sp?1800:300)):0;return [+avg.toFixed(2),+peak.toFixed(2),over,hr]};
        days[k]={o2:mk(o2,o2-rnd()*.4,'o2'),co:mk(co,co*(1.8+rnd()),'co'),h2s:mk(h2s,h2s*(1.5+rnd()),'h2s'),lel:mk(lel,lel*(1.5+rnd()),'lel')}}
      wx[w.id]=days});return wx}
  wexpRows(w,g,p){const db=this.db,days=(db.wx||{})[w.id]||{},f=this.dk(p.from),to=this.dk(p.to),B={},bk=k=>g==='day'?k:g==='month'?k.slice(0,7):k.slice(0,4),G4=['o2','co','h2s','lel'];
    Object.keys(days).filter(k=>k>=f&&k<=to).forEach(k=>{const b=bk(k);G4.forEach(gs=>{const v=days[k][gs];if(!v)return;B[b]=B[b]||{};const o=B[b][gs]=B[b][gs]||{s:0,h:0,e:null,o:0,a:0};o.s+=v[0]*v[3];o.h+=v[3];o.e=o.e==null?v[1]:(gs==='o2'?Math.min(o.e,v[1]):Math.max(o.e,v[1]));o.o+=v[2]})});
    db.alerts.forEach(a=>{if(a.workerId!==w.id||!a.gas||a.ts<p.from||a.ts>p.to)return;const b=bk(this.dk(a.ts));if(B[b]&&B[b][a.gas])B[b][a.gas].a++});
    const out=[];Object.keys(B).sort().reverse().forEach(b=>G4.forEach(gs=>{const o=B[b][gs];if(!o)return;const u=this.GAS[gs].u,avg=o.s/(o.h||1);out.push([w.id+' '+w.name,b,this.GAS[gs].n,this.fx(gs,avg)+' '+u,this.fx(gs,o.e)+' '+u,(o.o/60).toFixed(1),gs==='o2'?'—':(avg*o.h).toFixed(1)+' '+u+'·h',o.a])}));return out}
  wexpReport(p){const s=this.state,g=s.xg||'month',rows=[];this.db.workers.filter(w=>!s.xw||w.id===s.xw).forEach(w=>rows.push(...this.wexpRows(w,g,p)));return {title:'Exposición a gases por trabajador ('+({day:'diaria',month:'mensual',year:'anual'})[g]+')',cols:this.WXC,rows}}
  mkRoutes(){const o=[];this.LEVELS.forEach(L=>o.push({id:'RT-'+L.depth+'-1',lvl:L.id,name:'Ruta principal a la salida',pts:[[785,210],[420,210],[24,210]],active:true},{id:'RT-'+L.depth+'-2',lvl:L.id,name:'Ruta de rampa (zona A)',pts:[[150,170],[150,210],[24,210]],active:true}));return o}
  mkRefuges(){const o=[];this.LEVELS.forEach(L=>o.push({id:'RF-'+L.depth+'-1',lvl:L.id,name:'Refugio '+L.depth+'-1',x:650,y:350,cap:12},{id:'RF-'+L.depth+'-2',lvl:L.id,name:'Refugio '+L.depth+'-2',x:150,y:110,cap:8}));return o}
  zT(zid){const z=this.zn(zid);if(!z||!z.monitored)return 0;let L=z.unk?2:0;['co2','no2'].forEach(k=>{L=Math.max(L,this.lvl(k,z.gas[k]))});return L}
  resetPos(w){const z=this.ZONES.find(q=>q.lvl===w.lvl&&q.id.endsWith('-A'));w.zone=z.id;w.x=z.x+40+Math.random()*(z.w-80);w.y=z.y+50+Math.random()*(z.h-80);w.path=[]}
  exitPath(w){const f=this.zg(w.zone),fx=f?f.x+f.w/2:w.x;w.path=[];if(f&&Math.abs(w.y-210)>12)w.path.push([fx,f.top?f.y+f.h:f.y]);w.path.push([fx,210],[24,210])}
  changeLevel(w){const db=this.db,o=[w.lvl-1,w.lvl+1].filter(l=>l>=1&&l<=3&&!(db.evac&&db.evac[l])&&(w.certs||[]).includes('N'+l));if(!o.length||w.evacuated)return;const nl=o[Math.floor(Math.random()*o.length)],a=this.zg(w.zone);w.lvl=nl;this.resetPos(w);const z=this.zg(w.zone);this.ev('ubicacion',w.id+' cambió de nivel: '+a.depth+' → '+z.depth+' m ('+z.id+')',{workerId:w.id,deviceId:w.deviceId,zoneId:z.id})}
  startEvac(z){const db=this.db,lv=this.zg(z.id).lvl;db.evac=db.evac||{};if(db.evac[lv])return;const al=db.alerts.find(x=>x.key==='unknown:'+z.id&&x.status!=='Resuelta'),L=this.LEVELS[lv-1];db.evac[lv]={ts:Date.now(),zone:z.id,alertId:al&&al.id};let n=0;db.workers.forEach(w=>{if(w.lvl===lv&&!w.evacuated){w.evac=true;w.path=[];w.frozen=!!w.sos;n++}});this.ev('alerta','EVACUACIÓN ORDENADA: '+L.name+' ('+n+' trabajadores) por sustancia no identificada en '+z.id,{zoneId:z.id,prio:2,alertId:al&&al.id});this.toast('EVACUACIÓN: '+L.name+' · sustancia no identificada en '+z.id,'var(--color-accent)',al&&al.id)}
  endEvac(){const db=this.db;Object.keys(db.evac||{}).forEach(l=>{db.zones.forEach(z=>{if(this.zg(z.id).lvl==+l)z.unk=false});db.workers.forEach(w=>{if(w.lvl==+l){w.evac=false;if(w.evacuated){w.evacuated=false;this.resetPos(w)}}})});db.evac={}}
  wL(w){if(!this.onSite(w))return -2;if(w.evacuated)return 0;if(w.sos)return 2;if(this.zT(w.zone)===2)return 2;const d=this.wDev(w);if(!d||!this.conn(d)||!d.r)return -1;let L=0;['o2','co','h2s','lel'].forEach(k=>{const l=this.lvl(k,d.r[k]);if(l!=null)L=Math.max(L,l)});return Math.max(L,this.aLv(w),this.zT(w.zone))}
  zL(z){if(!z.monitored)return -1;let L=0;['o2','co','h2s','lel','co2','no2'].forEach(k=>{L=Math.max(L,this.lvl(k,z.gas[k]))});if(z.unk)L=2;if(this.db.workers.some(w=>w.zone===z.id&&!w.evacuated&&w.sos))L=2;return L}
  zoneAt(x,y,l){const z=this.ZONES.find(z=>z.lvl===l&&x>=z.x&&x<=z.x+z.w&&y>=z.y&&y<=z.y+z.h);return z?z.id:null}
  base(zid){const z=this.zg(zid),b=this.db.sim.base;return {o2:b.o2-(z.lvl-1)*.2,co:b.co+(z.id.slice(-1)==='D'?2:0),h2s:.3,lel:.5,co2:600+(z.lvl-1)*900,no2:.1,temp:z.tmp,hum:z.hum}}

  tick(){
    const db=this.db,S=db.sim,r=Math.random;db.tick++;const now=Date.now();
    if(S.scn===2&&S.scnEnd&&db.tick>=S.scnEnd){db.zones.forEach(z=>z.target=null);this.log('Escenario 2: la concentración regresa a valores normales (la alerta permanece abierta)','evt');S.scnEnd=0}
    const nz={o2:.04,co:.5,h2s:.06,lel:.25,co2:30,no2:.03};
    db.zones.forEach(z=>{if(!z.monitored)return;const T=Object.assign(this.base(z.id),z.target||{});
      ['o2','co','h2s','lel','co2','no2'].forEach(k=>{if(z.gas[k]==null)z.gas[k]=T[k];z.gas[k]=Math.max(0,z.gas[k]+(T[k]-z.gas[k])*.22+(r()-.5)*nz[k]);if(k==='o2')z.gas[k]=Math.min(21.5,z.gas[k])});
      z.temp+=(T.temp-z.temp)*.05+(r()-.5)*.2;z.hum+=(T.hum-z.hum)*.05+(r()-.5)*.6;
      const h=db.hist[z.id]=db.hist[z.id]||[];h.push({t:now,o2:z.gas.o2,co:z.gas.co,h2s:z.gas.h2s,lel:z.gas.lel,co2:z.gas.co2,no2:z.gas.no2,temp:z.temp,hum:z.hum});if(h.length>90)h.shift()});
    db.workers.forEach(w=>{if(!S.movement&&!w.evac)return;if(w.evacuated)return;if(!this.onSite(w))return;
      if(w.frozen){w.still++;return}
      if(w.evac&&!w.sos){if(!w.path.length)this.exitPath(w)}else{if(!w.path.length&&!w.frozen&&r()<.02)this.changeLevel(w);if(!w.path.length&&r()<.35)this.trip(w)}
      if(w.path.length){const p=w.path[0],dx=p[0]-w.x,dy=p[1]-w.y,d=Math.hypot(dx,dy);if(d<=40){w.x=p[0];w.y=p[1];w.path.shift()}else{w.x+=dx/d*40;w.y+=dy/d*40}w.still=0}else w.still++;
      if(w.evac&&!w.sos&&!w.path.length&&w.x<=30){w.evacuated=true;w.evac=false;this.ev('ubicacion',w.id+' evacuado: a salvo en superficie',{workerId:w.id,deviceId:w.deviceId,zoneId:w.zone});return}const z=this.zoneAt(w.x,w.y,w.lvl);if(z&&z!==w.zone){this.ev('ubicacion',w.id+' cambió de zona: '+w.zone+' → '+z,{workerId:w.id,deviceId:w.deviceId,zoneId:z});w.zone=z}});
    db.devices.forEach(d=>{
      if(!d.active)return;const w=this.wk(d.workerId);
      const miss=d.comm===false||r()<S.loss;
      if(!miss&&S.state==='running'){d.lastTick=db.tick;d.lastTs=now;d.signal=Math.max(35,Math.min(99,d.signal+(r()-.5)*8));
        if(w){const z=this.zn(w.zone),FR={o2:20.9,co:2,h2s:.2,lel:.3};const rr={};['o2','co','h2s','lel'].forEach(k=>{rr[k]=(!z.monitored&&!w.evacuated)||(d.sf&&d.sf[k])?null:Math.max(0,(w.evacuated?FR[k]:z.gas[k])+(r()-.5)*nz[k]*1.5)});d.r=rr;d.rts=now;this.expUpd(w,d,S)}else d.r=null}
      d.battery=Math.max(0,d.battery-.03*S.drain*(d.drain||1));
      if(d.drain>1&&d.battery<d.drain*0+14)d.drain=1;
      const c=this.conn(d);if(S.state==='running'&&d.wc!==c&&d.workerId)this.ev('conexion',d.id+(c?' reconectado':' sin comunicación (último dato desactualizado)'),{workerId:d.workerId,deviceId:d.id,zoneId:w&&w.zone,prio:c?null:1});d.wc=c});
    db.sim.conn.n++;const asg=db.devices.filter(d=>d.workerId&&d.active);db.sim.conn.ok+=asg.length?asg.filter(d=>this.conn(d)).length/asg.length:1;
    const pick=db.devices.filter(d=>d.workerId&&this.conn(d)&&d.r);[pick[Math.floor(r()*pick.length)],this.dv((this.wk(this.state.scn.worker)||{}).deviceId)].forEach(d=>{if(d&&d.r)this.log('IoT '+d.id+' → '+d.workerId+' O₂ '+this.fx('o2',d.r.o2)+' CO '+this.fx('co',d.r.co)+' H₂S '+this.fx('h2s',d.r.h2s)+' LEL '+this.fx('lel',d.r.lel),'tele')});
    if(S.state==='running')this.rules();
    if(db.tick%10===0)db.zones.forEach(z=>{db.readings.push({ts:now,zoneId:z.id,o2:+z.gas.o2.toFixed(2),co:+z.gas.co.toFixed(1),h2s:+z.gas.h2s.toFixed(2),lel:+z.gas.lel.toFixed(1),co2:+z.gas.co2.toFixed(0),no2:+z.gas.no2.toFixed(2),temp:+z.temp.toFixed(1),hum:+z.hum.toFixed(0)})});
    if(db.readings.length>2400)db.readings.splice(0,db.readings.length-2400);
    if(db.tick%5===0)this.save();
  }
  trip(w){const r=Math.random;let tz=w.zone;if(r()<.22){const opts=this.ZONES.filter(z=>z.lvl===w.lvl&&z.id!==w.zone&&(!z.restricted||w.authE||r()<.03));tz=opts[Math.floor(r()*opts.length)].id}this.route(w,tz)}
  route(w,tz){const t=this.zg(tz),f=this.zg(w.zone)||t,p=[];
    if(tz!==w.zone){const fy=f.top?f.y+f.h:f.y,ty=t.top?t.y+t.h:t.y,fx=f.x+f.w/2,tx=t.x+t.w/2;p.push([fx,fy],[fx,210],[tx,210],[tx,ty])}
    p.push([t.x+25+Math.random()*(t.w-50),t.y+35+Math.random()*(t.h-60)]);w.path=p}

  ensure(key,type,L,c){
    const db=this.db;let a=db.alerts.find(x=>x.key===key&&x.status!=='Resuelta');
    if(a){if(L>a.priority){a.priority=L;a.desc=this.desc(type,L,c);this.addAct(a,'Sistema','Escalada automática a prioridad '+this.PRIO[L]);this.ev('alerta',a.id+' escalada a '+this.PRIO[L],{workerId:a.workerId,deviceId:a.deviceId,zoneId:a.zoneId,prio:L,alertId:a.id});this.notify(a,'Escalada a '+this.PRIO[L]+': '+this.TYPES[type]+(a.workerId?' · '+a.workerId:''))}return}
    a={id:'AL-'+String(db.seq.alert++).padStart(4,'0'),ts:Date.now(),type,key,gas:c.k||null,priority:L,workerId:c.w?c.w.id:null,deviceId:c.d?c.d.id:null,zoneId:c.zone,desc:this.desc(type,L,c),status:'Nueva',owner:'',actions:[],ackAt:null,resolvedAt:null,riskCleared:false,reading:c.d&&c.d.r?Object.assign({},c.d.r,{at:Date.now()}):null};
    db.alerts.push(a);a.expoSec=Math.round(c.sec||((c.w||{}).expo||{})[c.k]||0);const o={workerId:a.workerId,deviceId:a.deviceId,zoneId:a.zoneId,prio:L,alertId:a.id};
    this.ev(type==='sos'?'sos':'alerta',a.id+' · '+this.TYPES[type]+': '+a.desc,o);this.notify(a);
    if(c.w&&c.k&&['gas','o2','expo'].includes(type)){c.w.expoLog=c.w.expoLog||[];c.w.expoLog.push({ts:Date.now(),gas:c.k,conc:c.x,secs:a.expoSec});if(c.w.expoLog.length>50)c.w.expoLog.shift()}
    if(c.d&&a.priority>=1)this.warnDevice(a,c.d)}
  desc(type,L,c){const t=this.db.cfg.thr;
    if(type==='expo'){const g=this.GAS[c.k],r=this.gr(c.k);return 'Exposición acumulada a '+g.n+': '+Math.round(c.sec||0)+' s fuera del límite permitido ('+(c.k==='o2'?'mín. ':'')+r.limit+' '+g.u+')'}
    if(type==='gas'){const g=this.GAS[c.k];return g.n+' en '+this.fx(c.k,c.x)+' '+g.u+' supera el umbral de '+(L===2?'nivel crítico':'advertencia')+' ('+t[c.k][L===2?'c':'w']+' '+g.u+')'}
    if(type==='o2')return 'Oxígeno en '+this.fx('o2',c.x)+' % fuera del rango de simulación ('+t.o2[L===2?'c':'w']+' % mín.)';
    if(type==='sos')return 'El trabajador activó el botón SOS';
    if(type==='offline')return 'Sin comunicación; el último dato conocido está desactualizado';
    if(type==='battery')return 'Batería en '+Math.round(c.d.battery)+'%';
    if(type==='sensor')return 'Sensor '+this.GAS[c.k].n+' sin lectura válida';
    if(type==='immobile')return 'Sin movimiento durante '+c.w.still+' ciclos';
    if(type==='unknown')return 'Se detectó una sustancia no identificada en '+c.zone+'. Evacuar el nivel de inmediato; no reingresar hasta identificarla.';
    return 'Ingreso sin autorización a zona restringida ('+c.zone+')'}
  addAct(a,by,text){a.actions.push({ts:Date.now(),by,text})}
  rules(){
    const db=this.db,t=db.cfg,live=new Set();
    db.devices.forEach(d=>{if(!d.active||!d.workerId)return;const w=this.wk(d.workerId),c=this.conn(d);if(w&&!this.onSite(w))return;
      if(c&&w){const zn=this.zn(w.zone);
        if(zn.monitored&&!w.evacuated)['o2','co','h2s','lel'].forEach(k=>{const x=d.r&&d.r[k];if(x==null)return;const L=this.lvl(k,x);if(L>0){const ty=k==='o2'?'o2':'gas',key=ty+':'+k+':'+d.id;live.add(key);this.ensure(key,ty,L,{d,w,zone:w.zone,k,x})}});
        ['o2','co','h2s','lel'].forEach(k=>{const sec=(w.expo||{})[k]||0;if(sec>=db.cfg.expoMax&&d.id===w.deviceId){const key='expo:'+k+':'+d.id;live.add(key);this.ensure(key,'expo',sec>=db.cfg.expoMax*2?2:1,{d,w,zone:w.zone,k,x:d.r&&d.r[k],sec})}});
        const f=Object.keys(d.sf||{}).filter(k=>d.sf[k]);if(f.length){const key='sensor:'+d.id;live.add(key);if(!d.faults.some(x=>x.open)){d.faults.push({ts:Date.now(),text:'Fallo de sensor '+f.map(k=>this.GAS[k].n).join(', '),open:true})}this.ensure(key,'sensor',1,{d,w,zone:w.zone,k:f[0]})}else d.faults.forEach(x=>x.open=false);
        if(d.battery<t.battWarn){const key='battery:'+d.id;live.add(key);this.ensure(key,'battery',d.battery<10?1:0,{d,w,zone:w.zone})}}
      if(!c&&w){const key='offline:'+d.id;live.add(key);if(!d.faults.some(x=>x.open&&x.off))d.faults.push({ts:Date.now(),text:'Pérdida de comunicación',open:true,off:true});this.ensure(key,'offline',1,{d,w,zone:w.zone})}else d.faults.forEach(x=>{if(x.off)x.open=false})});
    db.workers.forEach(w=>{const d=this.wDev(w);
      if(w.sos){const key='sos:'+w.id;live.add(key);this.ensure(key,'sos',2,{d,w,zone:w.zone})}
      if(db.sim.movement&&w.still>=t.immobile){const key='immobile:'+w.id;live.add(key);this.ensure(key,'immobile',1,{d,w,zone:w.zone})}
      if(this.zg(w.zone).restricted&&!w.authE){const key='restricted:'+w.id;live.add(key);this.ensure(key,'restricted',1,{d,w,zone:w.zone})}});
    db.zones.forEach(z=>{if(!z.monitored)return;if(db.workers.some(w=>w.zone===z.id&&!w.evacuated&&this.wDev(w)&&this.conn(this.wDev(w))))return;
      ['o2','co','h2s','lel'].forEach(k=>{const L=this.lvl(k,z.gas[k]);if(L>0){const ty=k==='o2'?'o2':'gas',key=ty+':'+k+':'+z.id;live.add(key);this.ensure(key,ty,L,{d:null,w:null,zone:z.id,k,x:z.gas[k]})}})});
    db.zones.forEach(z=>{if(!z.monitored)return;['co2','no2'].forEach(k=>{const L=this.lvl(k,z.gas[k]);if(L>0){const key='gas:'+k+':'+z.id;live.add(key);this.ensure(key,'gas',L,{d:null,w:null,zone:z.id,k,x:z.gas[k]})}});if(z.unk){const key='unknown:'+z.id;live.add(key);this.ensure(key,'unknown',2,{d:null,w:null,zone:z.id});this.startEvac(z)}});
    db.alerts.forEach(a=>{if(a.status==='Resuelta'||!a.key)return;const was=a.riskCleared;a.riskCleared=!live.has(a.key);if(!was&&a.riskCleared)this.ev('estado',a.id+': condición de riesgo normalizada (alerta pendiente de gestión)',{workerId:a.workerId,deviceId:a.deviceId,zoneId:a.zoneId,alertId:a.id})})}

  clearScn(){const db=this.db;db.zones.forEach(z=>{z.target=null;z.unk=false});db.evac={};db.workers.forEach(w=>{w.sos=false;w.frozen=false;w.evac=false;if(w.evacuated){w.evacuated=false;this.resetPos(w)}});db.devices.forEach(d=>{d.comm=true;d.drain=1;d.sf={}});db.sim.scnEnd=0}
  runScn(n){
    if(!this.can())return this.toast('Permisos insuficientes para el rol actual');
    const db=this.db,S=db.sim,p=this.state.scn,w=this.wk(p.worker)||db.workers[0],d=this.wDev(w);
    this.clearScn();S.scn=n;this.aud('Ejecutar escenario '+n,'');
    if(S.state!=='running'){S.state='running';this.loop()}
    const names=['','Operación normal','Concentración peligrosa de gases','Emergencia SOS','Pérdida de comunicación','Batería baja','Fallo de sensor','Desplazamiento de trabajador','Sustancia desconocida (evacuación)'];
    this.log('Ejecutando escenario '+n+': '+names[n],'evt');this.ev('estado','Escenario de simulación ejecutado: '+names[n],{});
    if(n===2){const z=this.zn(p.zone),T={co:95,h2s:20,lel:40,o2:16,co2:35000,no2:12};z.target={[p.gas]:T[p.gas]};S.scnEnd=db.tick+60}
    if(n===3){w.sos=true;w.frozen=true;this.ev('sos','SOS activado por '+w.id+' en '+w.zone,{workerId:w.id,deviceId:w.deviceId,zoneId:w.zone,prio:2})}
    if(n===4&&d)d.comm=false;
    if(n===5&&d){d.battery=Math.min(d.battery,38);d.drain=40}
    if(n===6&&d)d.sf={[['o2','co','h2s','lel'].includes(p.gas)?p.gas:'co']:true};
    if(n===8){const z=this.zn(p.zone);z.unk=true;z.unkAt=Date.now();this.ev('alerta','Detector fijo de '+p.zone+': firma de sustancia no identificada',{zoneId:p.zone,prio:2})}
    if(n===7){const o=this.ZONES.filter(z=>z.lvl===w.lvl&&!z.restricted&&z.id!==w.zone).sort(()=>Math.random()-.5).slice(0,3);w.path=[];let cur=w.zone;let all=[];o.forEach(z=>{const t=this.zg(z.id),f=this.zg(cur),fy=f.top?f.y+f.h:f.y,ty=t.top?t.y+t.h:t.y;all.push([f.x+f.w/2,fy],[f.x+f.w/2,210],[t.x+t.w/2,210],[t.x+t.w/2,ty],[t.x+40+Math.random()*(t.w-80),t.y+40+Math.random()*(t.h-70)]);cur=z.id});w.path=all}
    this.save();this.forceUpdate()}
  restartScn(){const n=this.db.sim.scn;if(!n)return this.toast('No hay escenario activo para reiniciar');this.runScn(n)}

  // supervisor actions
  guard(){if(!this.can()){this.toast('Permisos insuficientes: el rol Observador es de solo lectura');return false}return true}
  alert(id){return this.db.alerts.find(a=>a.id===id)}
  doAlert(id,op){
    if(!this.guard())return;const a=this.alert(id),ob=this.state.ob,by=this.db.cfg.user,o={workerId:a.workerId,deviceId:a.deviceId,zoneId:a.zoneId,alertId:a.id,prio:a.priority};
    if(op==='note'){if(!ob.obs.trim())return this.setState({ob:Object.assign({},ob,{err:'Escriba una observación para registrarla.'})});this.addAct(a,by,ob.obs.trim());this.ev('supervisor',a.id+': observación registrada por '+by,o)}
    if(op==='ack'){a.status='Reconocida';a.ackAt=Date.now();a.owner=a.owner||ob.owner||by;this.addAct(a,by,'Alerta reconocida');this.ev('supervisor',a.id+' reconocida por '+by,o)}
    if(op==='att'){a.status='En atención';if(!a.ackAt)a.ackAt=Date.now();a.owner=a.owner||ob.owner||by;this.addAct(a,by,'Cambio de estado a En atención'+(ob.obs.trim()?': '+ob.obs.trim():''));this.ev('supervisor',a.id+' en atención ('+a.owner+')',o)}
    if(op==='res'){if(!ob.obs.trim()&&a.actions.filter(x=>x.by!=='Sistema').length<2)return this.setState({ob:Object.assign({},ob,{err:'Registre las acciones realizadas antes de resolver.'})});
      a.status='Resuelta';a.resolvedAt=Date.now();if(!a.ackAt)a.ackAt=a.resolvedAt;this.addAct(a,by,'Resuelta y cerrada'+(ob.obs.trim()?': '+ob.obs.trim():''));this.ev('supervisor',a.id+' resuelta y cerrada por '+by,o);
      if(a.type==='sos'){const w=this.wk(a.workerId);if(w){w.sos=false;w.frozen=false}}}
    this.aud(({ack:'Reconocer alerta',att:'Alerta en atención',res:'Resolver alerta',note:'Observación en alerta'})[op],a.id);this.setState({ob:{owner:a.owner,obs:'',err:''}});this.save();this.forceUpdate()}
  openAlert(id){const a=this.alert(id);this.setState({drawer:{k:'alert',id},bell:false,ob:{owner:a?a.owner:'',obs:'',err:''}})}
  assign(wid,did,o){o=o||{};const w=this.wk(wid),d=this.dv(did);if(!w||!d)return 'Seleccione trabajador y dispositivo.';
    if(d.workerId===wid)return 'El dispositivo ya está asignado a este trabajador.';
    if(d.workerId)return 'El dispositivo ya está asignado a otro trabajador.';
    const st=this.admSt(d);if(st!=='Disponible')return 'El dispositivo no está disponible ('+st+').';
    const now=Date.now();w.devices=w.devices||[];w.devices.push(did);d.workerId=wid;d.lastTick=this.db.tick;if(!w.deviceId||o.primary)w.deviceId=did;
    d.assigns.push({wid,from:now,to:null});w.devHist.push({did,from:now,to:null});
    this.ev('estado',did+' asignado a '+wid+(w.deviceId===did?' (principal)':' (secundario)'),{workerId:wid,deviceId:did,zoneId:w.zone});this.aud('Asignar dispositivo',did+' → '+wid);return ''}
  unassign(wid,did){if(!this.guard())return;const w=this.wk(wid);if(!w)return;did=did||w.deviceId;const d=this.dv(did);if(!d)return;const now=Date.now();
    w.devices=(w.devices||[]).filter(x=>x!==did);if(w.deviceId===did)w.deviceId=w.devices[0]||null;d.workerId=null;d.r=null;
    d.assigns.forEach(a=>{if(!a.to&&a.wid===wid)a.to=now});w.devHist.forEach(h=>{if(!h.to&&h.did===did)h.to=now});
    this.ev('estado',did+' desasignado de '+wid,{workerId:wid,deviceId:did,zoneId:w.zone});this.aud('Desasignar dispositivo',did+' de '+wid);this.save();this.forceUpdate()}
  makePrimary(wid,did){if(!this.guard())return;const w=this.wk(wid);w.deviceId=did;this.ev('estado',did+' definido como dispositivo principal de '+wid,{workerId:wid,deviceId:did});this.aud('Cambiar dispositivo principal',did+' · '+wid);this.save();this.forceUpdate()}
  toggleDev(id){if(!this.guard())return;const d=this.dv(id);d.active=!d.active;this.aud(d.active?'Activar dispositivo':'Desactivar dispositivo',id);if(d.active){d.lastTick=this.db.tick;d.lastTs=Date.now()}this.ev('estado',id+(d.active?' activado':' desactivado (fuera de servicio)'),{workerId:d.workerId,deviceId:id});this.save();this.forceUpdate()}

  // modals
  setMv(k,v){this.setState(s=>({modal:Object.assign({},s.modal,{vals:Object.assign({},s.modal.vals,{[k]:v}),err:''})}))}
  freeDevs(){return this.db.devices.filter(d=>!d.workerId&&this.admSt(d)==='Disponible').map(d=>({v:d.id,l:d.id+' · '+d.model}))}
  openModal(kind,id){
    if(!this.guard())return;const db=this.db;let m={kind,id,vals:{},err:''};
    if(kind==='newWorker')m.vals={name:'',dni:'',cargo:this.CARGOS[0],contractor:this.CONTR[0],area:'450-A',turno:'Mañana',entry:this.iso(Date.now()),status:'Activo',en:'',ep:'',blood:'O+',allergies:'Ninguna registrada',cN1:false,cN2:true,cN3:false,cE:false,photo:null,dev:'',dev2:''};
    if(kind==='editWorker'){const w=this.wk(id);m.vals={name:w.name,dni:w.dni,cargo:w.cargo,contractor:w.contractor,area:w.area,turno:w.turno,entry:w.entry,status:w.status,en:w.emerg.name,ep:w.emerg.phone,blood:w.blood,allergies:w.allergies,cN1:w.certs.includes('N1'),cN2:w.certs.includes('N2'),cN3:w.certs.includes('N3'),cE:w.certs.includes('E'),photo:w.photo}}
    if(kind==='newRefuge'){const n=(db.refuges||[]).filter(r=>r.lvl===id.lvl).length+1;m.vals={name:'Refugio '+this.LEVELS[id.lvl-1].depth+'-'+n,cap:'10',x:id.x,y:id.y,lvl:id.lvl}}
    if(kind==='newRoute'){const n=(db.routes||[]).filter(r=>r.lvl===this.state.mapLevel).length+1;m.vals={name:'Ruta '+this.LEVELS[this.state.mapLevel-1].depth+'-'+n}}
    if(kind==='assignDev')m.vals={dev:(this.freeDevs()[0]||{}).v||'',primary:!this.wk(id).deviceId};
    if(kind==='newDevice'){const n=Math.max(...db.devices.map(x=>+x.id.slice(4)),0)+1;m.vals={qr:'',serial:'SN-MSC-'+(2400000+n*131),type:'Monitor personal multigás',model:'MSC-G4 Multigás (simulado)',manu:'Minetech Instruments (ficticio)',acquired:this.iso(Date.now()),maintDate:this.iso(Date.now()),adm:'Disponible',fw:'v2.4.0',battery:'100',s0:true,s1:true,s2:true,s3:true,obs:''}}
    if(kind==='maint')m.vals={date:this.iso(Date.now()),text:'',adm:'Disponible'};
    if(kind==='newGas')m.vals={code:'GAS-',name:'',formula:'',desc:'',unit:'ppm',limit:'',warn:'',crit:'',color:'Azul',priority:'Media',status:'Activo',obs:''};
    if(kind==='editGas'){const g=db.gases.find(x=>x.code===id);m.vals={code:g.code,name:g.name,formula:g.formula,desc:g.desc,unit:g.unit,limit:String(g.limit),warn:String(g.warn),crit:String(g.crit),color:g.colorName||'Gris',priority:g.priority,status:g.active?'Activo':'Inactivo',obs:g.obs||''}}
    if(kind==='editDevice'){const d=this.dv(id);m.vals={qr:d.qr,serial:d.serial,type:d.type,model:d.model,manu:d.manu,acquired:d.acquired,maintDate:d.maintDate,adm:d.adm,fw:d.fw,battery:String(Math.round(d.battery)),s0:d.sensors.includes('O₂'),s1:d.sensors.includes('CO'),s2:d.sensors.includes('H₂S'),s3:d.sensors.includes('LEL'),obs:d.obs}}
    if(kind==='assignWorker')m.vals={worker:(db.workers.filter(w=>this.onSite(w))[0]||{}).id||'',primary:false};
    this.setState({modal:m})}
  submitModal(){
    const m=this.state.modal,v=m.vals,db=this.db;let err='';
    if(m.kind==='newWorker'||m.kind==='editWorker'){
      const ed=m.kind==='editWorker',w0=ed?this.wk(m.id):null,z=this.zg(v.area),certs=['N1','N2','N3','E'].filter(k=>v['c'+k]),fr=this.freeDevs();
      if(!v.name.trim())err='Ingrese nombres y apellidos.';
      else if(!/^\d{8}$/.test(String(v.dni).trim()))err='El DNI debe tener 8 dígitos.';
      else if(db.workers.some(x=>x.dni===String(v.dni).trim()&&x!==w0))err='Ya existe un trabajador con ese DNI.';
      else if(!certs.includes('N'+z.lvl))err='Sin certificación para el nivel del área asignada ('+z.depth+' m).';
      else if(z.restricted&&!certs.includes('E'))err='El área asignada es restringida: falta la autorización para zonas restringidas.';
      else if(!v.en.trim()||!String(v.ep).trim())err='Ingrese el contacto de emergencia (nombre y teléfono).';
      else if(!ed&&v.dev&&v.dev===v.dev2)err='Seleccione dispositivos distintos para principal y secundario.';
      else if(!ed&&((v.dev&&!fr.some(x=>x.v===v.dev))||(v.dev2&&!fr.some(x=>x.v===v.dev2))))err='Un dispositivo seleccionado ya no está disponible.';
      if(!err){const common={name:v.name.trim(),dni:String(v.dni).trim(),cargo:v.cargo,contractor:v.contractor,area:v.area,turno:v.turno,entry:v.entry,status:v.status,emerg:{name:v.en.trim(),phone:String(v.ep).trim()},blood:v.blood,allergies:v.allergies,certs,authE:certs.includes('E'),photo:v.photo||null};
        if(ed){Object.assign(w0,common);this.ev('estado','Datos de '+w0.id+' actualizados',{workerId:w0.id,deviceId:w0.deviceId})}
        else{const n=Math.max(...db.workers.map(x=>+x.id.slice(3)),0)+1,id='TR-'+String(n).padStart(3,'0');
          const w=this.fillWorker(Object.assign({id,zone:v.area,lvl:z.lvl,x:z.x+30+Math.random()*(z.w-60),y:z.y+40+Math.random()*(z.h-70),path:[],sos:false,frozen:false,still:0,deviceId:null,hue:Math.floor(Math.random()*360),reg:Date.now()},common));db.workers.push(w);m.id=id;
          this.ev('estado','Trabajador '+id+' registrado: '+w.name+' (DNI '+w.dni+')',{workerId:id,zoneId:v.area});
          if(v.dev)this.assign(id,v.dev,{primary:true});if(v.dev2)this.assign(id,v.dev2,{})}}}
    if(m.kind==='emgAct')this.emgDo(m.id);
    if(m.kind==='newRefuge'){if(!v.name.trim())err='Ingrese un nombre.';else{const id='RF-'+Date.now().toString(36);db.refuges.push({id,lvl:v.lvl,name:v.name.trim(),x:v.x,y:v.y,cap:Math.max(1,+v.cap||1)});this.ev('estado','Refugio registrado: '+v.name.trim()+' ('+this.LEVELS[v.lvl-1].name+')',{});this.setState({mapMode:null})}}
    if(m.kind==='newRoute'){if(!v.name.trim())err='Ingrese un nombre.';else{const lv=this.state.mapLevel;db.routes.push({id:'RT-'+Date.now().toString(36),lvl:lv,name:v.name.trim(),pts:this.state.draft.slice(),active:true});this.ev('estado','Ruta de evacuación registrada: '+v.name.trim()+' ('+this.LEVELS[lv-1].name+')',{});this.setState({mapMode:null,draft:[]})}}
    if(m.kind==='assignDev')err=this.assign(m.id,v.dev,{primary:!!v.primary});
    if(m.kind==='assignWorker')err=this.assign(v.worker,m.id,{primary:!!v.primary});
    if(m.kind==='newDevice'||m.kind==='editDevice'){
      const ed=m.kind==='editDevice',d0=ed?this.dv(m.id):null,bat=+v.battery;
      if(!String(v.serial).trim())err='Ingrese el número de serie.';
      else if(db.devices.some(x=>x.serial===String(v.serial).trim()&&x!==d0))err='Ya existe un dispositivo con ese número de serie.';
      else if(v.qr&&db.devices.some(x=>x.qr===String(v.qr).trim()&&x!==d0))err='Ese código QR ya está registrado.';
      else if(!(bat>=0&&bat<=100))err='La batería debe estar entre 0 y 100 %.';
      else if(!v.model.trim())err='Ingrese el modelo.';
      else if(ed&&d0.workerId&&v.adm!=='Disponible')err='El dispositivo está asignado: desasígnelo antes de cambiar su estado a '+v.adm+'.';
      if(!err){const sensors=['O₂','CO','H₂S','LEL'].filter((x,i)=>v['s'+i]),f={serial:String(v.serial).trim(),type:v.type,model:v.model.trim(),manu:v.manu,acquired:v.acquired,maintDate:v.maintDate,adm:v.adm,fw:v.fw,battery:bat,sensors,obs:v.obs};
        if(ed){const was=d0.adm;Object.assign(d0,f,{qr:String(v.qr||d0.qr).trim()});if(v.adm==='Dañado'&&was!=='Dañado')d0.faults.push({ts:Date.now(),text:'Dispositivo marcado como dañado',open:false});this.ev('estado',d0.id+' editado ('+d0.adm+')',{deviceId:d0.id,workerId:d0.workerId})}
        else{const n=Math.max(...db.devices.map(x=>+x.id.slice(4)),0)+1,d=this.mkDevice(n,bat);Object.assign(d,f,{qr:String(v.qr).trim()||'QR-'+d.id,lastTick:db.tick});db.devices.push(d);m.id=d.id;this.ev('estado','Dispositivo '+d.id+' registrado (serie '+d.serial+')',{deviceId:d.id})}}}
    if(m.kind==='maint'){const d=this.dv(m.id);if(!v.text.trim())err='Describa el mantenimiento realizado.';else if(d.workerId&&v.adm!=='Disponible')err='Desasigne el dispositivo antes de enviarlo a mantenimiento.';else{d.maint.push({ts:new Date(v.date+'T12:00:00').getTime(),text:v.text.trim()});d.maintDate=v.date;d.adm=v.adm;this.ev('estado','Mantenimiento registrado en '+d.id+': '+v.text.trim(),{deviceId:d.id,workerId:d.workerId})}}
    if(m.kind==='newGas'||m.kind==='editGas'){const ed=m.kind==='editGas',g0=ed?db.gases.find(x=>x.code===m.id):null,lim=+v.limit,wn=+v.warn,cr=+v.crit,min=ed?g0.dir==='min':false;
      if(!v.code.trim()||!v.name.trim()||!v.formula.trim())err='Código, nombre y fórmula son obligatorios.';
      else if(db.gases.some(x=>x.code===v.code.trim()&&x!==g0))err='Ya existe un gas con ese código.';
      else if([v.limit,v.warn,v.crit].some(x=>x===''||isNaN(+x)))err='Ingrese límite, advertencia y crítico como números.';
      else if(min?!(cr<wn&&wn<=lim):!(lim<=wn&&wn<=cr))err=min?'Para oxígeno (mínimo): crítico < advertencia ≤ límite.':'Se requiere límite ≤ advertencia ≤ crítico.';
      if(!err){const f={code:v.code.trim(),name:v.name.trim(),formula:v.formula.trim(),desc:v.desc,unit:v.unit,limit:lim,warn:wn,crit:cr,colorName:v.color,color:this.COLORS[v.color],priority:v.priority,active:v.status==='Activo',obs:v.obs};
        if(ed)Object.assign(g0,f);else db.gases.push(Object.assign({key:'',dir:'max'},f));this.syncThr(db);this.ev('estado','Gas '+(ed?'actualizado':'registrado')+': '+f.name+' ('+f.code+')',{})}}
    if(err){this.setState({modal:Object.assign({},m,{err})});return}
    this.aud(({newWorker:'Registrar trabajador',editWorker:'Editar trabajador',newDevice:'Registrar dispositivo',editDevice:'Editar dispositivo',assignDev:'Asignar dispositivo',assignWorker:'Asignar dispositivo',newRefuge:'Registrar refugio',newRoute:'Registrar ruta de evacuación',emgAct:'Acción de emergencia',maint:'Registrar mantenimiento',newGas:'Registrar gas',editGas:'Editar gas'})[m.kind]||m.kind,(typeof m.id==='string'?m.id+' ':'')+(v.name||''));
    this.save();this.setState({modal:null});this.forceUpdate()}

  setF(g,k,v){this.setState(s=>({[g]:Object.assign({},s[g],{[k]:v})}))}
  hf(g,k){return e=>this.setF(g,k,e.target.value)}
  per(){const s=this.state,now=Date.now();let from,to=now;if(s.period==='day')from=now-864e5;else if(s.period==='week')from=now-7*864e5;else if(s.period==='month')from=now-30*864e5;else if(s.period==='year')from=now-365*864e5;else{from=s.pf?new Date(s.pf+'T00:00:00').getTime():now-7*864e5;to=s.pt?new Date(s.pt+'T23:59:59').getTime():now}return {from,to}}
  csv(name,cols,rows){const q=x=>'"'+String(x).replace(/"/g,'""')+'"';const t='\ufeff'+[cols].concat(rows).map(r=>r.map(q).join(',')).join('\n');const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([t],{type:'text/csv;charset=utf-8'}));a.download=name+'.csv';document.body.appendChild(a);a.click();a.remove()}
  pdf(title,cols,rows,range){const f=document.createElement('iframe');f.style.cssText='position:fixed;width:0;height:0;border:0';document.body.appendChild(f);const e=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;');
    f.srcdoc='<html><head><meta charset="utf-8"><style>body{font:12px Archivo,Arial,sans-serif;color:#201e1d;margin:24px}h1{font-size:20px;margin:0}p{margin:4px 0 14px;color:#605d5d}table{border-collapse:collapse;width:100%}th{text-align:left;border-bottom:2px solid #201e1d;padding:5px;font-size:10px;text-transform:uppercase}td{border-bottom:1px solid #bab6b6;padding:5px}</style></head><body><h1>MineSafe Cloud · '+e(title)+'</h1><p>'+e(range)+' · Generado '+this.dt(Date.now())+' · Datos simulados, sin validez operativa real</p><table><thead><tr>'+cols.map(c=>'<th>'+e(c)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(c=>'<td>'+e(c)+'</td>').join('')+'</tr>').join('')+'</tbody></table></body></html>';
    f.onload=()=>{try{f.contentWindow.focus();f.contentWindow.print()}catch(x){}setTimeout(()=>f.remove(),4000)}}
  report(){
    const db=this.db,s=this.state,p=this.per(),t=s.repType,A=db.alerts.filter(a=>a.ts>=p.from&&a.ts<=p.to).sort((a,b)=>b.ts-a.ts),m=x=>x?Math.round(x/60000)+' min':'—';
    const nm=id=>{const w=this.wk(id);return w?id+' '+w.name:'—'};
    if(t==='wexp')return this.wexpReport(p);
    if(t==='alerts')return {title:'Alertas por periodo',cols:['Código','Fecha','Tipo','Prioridad','Trabajador','Zona','Estado'],rows:A.map(a=>[a.id,this.dt(a.ts),this.TYPES[a.type],this.PRIO[a.priority],nm(a.workerId),a.zoneId,a.status])};
    if(t==='workers'){const g={};A.forEach(a=>{if(a.workerId){g[a.workerId]=g[a.workerId]||{n:0,c:0};g[a.workerId].n++;if(a.priority===2)g[a.workerId].c++}});const E={};db.events.filter(e=>e.ts>=p.from&&e.ts<=p.to&&e.workerId).forEach(e=>E[e.workerId]=(E[e.workerId]||0)+1);
      return {title:'Eventos por trabajador',cols:['Trabajador','Alertas','Críticas','Eventos registrados'],rows:db.workers.map(w=>[nm(w.id),(g[w.id]||{n:0}).n,(g[w.id]||{c:0}).c,E[w.id]||0]).sort((a,b)=>b[1]-a[1]||b[3]-a[3])}}
    if(t==='env'){const R=db.readings.filter(r=>r.ts>=p.from&&r.ts<=p.to);return {title:'Condiciones ambientales por zona',cols:['Zona','Muestras','O₂ prom. %','CO prom. ppm','CO máx. ppm','H₂S máx. ppm','LEL máx. %','Temp. prom. °C','Hum. prom. %'],rows:this.ZONES.map(z=>{const r=R.filter(x=>x.zoneId===z.id),av=k=>r.length?(r.reduce((a,b)=>a+b[k],0)/r.length).toFixed(1):'—',mx=k=>r.length?Math.max(...r.map(x=>x[k])).toFixed(1):'—';return [z.id+' '+z.name,r.length,av('o2'),av('co'),mx('co'),mx('h2s'),mx('lel'),av('temp'),av('hum')]})}}
    if(t==='devices')return {title:'Estado de dispositivos',cols:['Dispositivo','Modelo','Trabajador','Estado','Batería %','Señal %','Última comunicación','Fallas registradas'],rows:db.devices.map(d=>[d.id,d.model,nm(d.workerId),this.devSt(d).n,Math.round(d.battery),Math.round(d.signal),this.dt(d.lastTs),d.faults.length])};
    if(t==='times')return {title:'Tiempos de atención',cols:['Código','Fecha','Prioridad','Tiempo a reconocimiento','Tiempo a resolución','Responsable'],rows:A.map(a=>[a.id,this.dt(a.ts),this.PRIO[a.priority],a.ackAt?m(a.ackAt-a.ts):'Sin reconocer',a.resolvedAt?m(a.resolvedAt-a.ts):'Abierta',a.owner||'—'])};
    return {title:'Incidencias registradas',cols:['Código','Fecha','Tipo','Descripción','Acciones','Estado','Responsable'],rows:A.map(a=>[a.id,this.dt(a.ts),this.TYPES[a.type],a.desc,a.actions.length,a.status,a.owner||'—'])}}
  lineChart(series,thr,ymin,ymax){
    const W=400,H=140;let lo=ymin,hi=ymax;if(lo==null){const all=[].concat(...series.map(s=>s.vals)).filter(v=>v!=null);lo=all.length?Math.min(...all):0;hi=all.length?Math.max(...all):1;const pd=(hi-lo)*.15||1;lo-=pd;hi+=pd}
    const Y=v=>(H-6-(v-lo)/(hi-lo)*(H-12)).toFixed(1);
    const paths=series.map(s=>{const n=s.vals.length;let d='',pen=false;s.vals.forEach((v,i)=>{if(v==null){pen=false;return}d+=(pen?'L':'M')+(n>1?i/(n-1)*W:0).toFixed(1)+' '+Y(v)+' ';pen=true});return {d,color:s.color}});
    return {paths,grid:[0,1,2,3].map(i=>({y:6+i*(H-12)/3})),thr:(thr||[]).filter(t=>t.v>lo&&t.v<hi).map(t=>({y:Y(t.v),c:t.c})),lo,hi}}

  renderVals(){
    const db=this.db,s=this.state,v=s.view,V={};
    const B=(label,go,o)=>{o=o||{};return {label,go,bg:o.p?'var(--ms-primary)':'transparent',fg:o.p?'#fff':'var(--color-text)',bd:o.p?'var(--ms-primary)':o.red?'var(--color-accent)':'var(--color-divider)',dis:!!o.dis,op:o.dis?.45:1}};
    const F=(label,value,on,o)=>{o=o||{};return {label,value,on,isSel:!!o.opts,isIn:!o.opts&&o.type!=='check'&&o.type!=='file',isFile:o.type==='file',hint:o.hint||'',isCk:o.type==='check',type:o.type||'text',ph:o.ph||'',options:o.opts||[],w:o.w||'170px',span:o.span||'auto',min:o.min,max:o.max,step:o.step}};
    const C=(t,o)=>Object.assign({t,bg:'transparent',fg:'inherit',pad:'0',fw:'400',ff:'inherit',hasAv:false,av:'',avbg:'',hasSub:false,sub:''},o||{});
    const bdg=(t,L)=>{const l=this.lv(L);return C(t,{bg:l.bg,fg:l.fg,pad:'2px 9px',fw:'600'})};
    const pbd=p=>{const l=this.pb(p);return C(this.PRIO[p],{bg:l.bg,fg:l.fg,pad:'2px 9px',fw:'600'})};
    const nm=id=>{const w=this.wk(id);return w?w.name:'—'};
    const zopts=[{v:'',l:'Todas'}].concat(this.ZONES.map(z=>({v:z.id,l:z.id+' · '+z.name})));
    const act=db.alerts.filter(a=>a.status!=='Resuelta');
    const cannot=!this.can();

    const ICON={home:'M3 10.5 12 3l9 7.5V21H3z M9 21v-7h6v7',workers:'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2 M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M22 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',env:'M17.7 7.7a2.5 2.5 0 1 1 1.8 4.3H2 M9.6 4.6A2 2 0 1 1 11 8H2 M12.6 19.4A2 2 0 1 0 14 16H2',alerts:'M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z M12 9v4 M12 17h.01',devices:'M4 4h16v16H4z M9 9h6v6H9z M9 1v3 M15 1v3 M9 20v3 M15 20v3 M20 9h3 M20 14h3 M1 9h3 M1 14h3',history:'M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z M14 2v6h6 M8 13h8 M8 17h8',stats:'M3 3v18h18 M7 16V10 M12 16V6 M17 16v-4',gases:'M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9z',sim:'M10 2h4 M12 2v7.5L5 20a1 1 0 0 0 .9 1.5h12.2A1 1 0 0 0 19 20l-7-10.5 M8.5 14h7',cfg:'M4 21v-7 M4 10V3 M12 21v-9 M12 8V3 M20 21v-5 M20 12V3 M1 14h6 M9 8h6 M17 16h6'};
    const NAV=[['home','Inicio'],['workers','Monitoreo de trabajadores'],['env','Control ambiental'],['alerts','Gestión de alertas'],['devices','Dispositivos IoT'],['gases','Registro de gases'],['history','Historial y reportes'],['stats','Estadísticas'],['sim','Simulador IoT'],['cfg','Configuración']];
    const GR={home:'Operación',devices:'Equipos y datos',sim:'Sistema'};V.nav=[].concat(...NAV.map(n=>{const it={isItem:true,isHead:false,label:n[1],icon:ICON[n[0]],go:()=>this.setState({view:n[0],bell:false}),bg:v===n[0]?'oklch(0.94 0.035 255)':'transparent',fg:v===n[0]?'var(--ms-primary)':'var(--color-neutral-700)',fw:v===n[0]?'800':'400',hasBadge:n[0]==='alerts'&&act.length>0,badge:act.length};return GR[n[0]]?[{isHead:true,isItem:false,label:GR[n[0]]},it]:[it]}));
    V.viewTitle=v==='home'?'Centro de control':(NAV.find(n=>n[0]===v)||[])[1]||'Panel de emergencia';V.showHead=v==='home'||v==='env';
    V.viewDesc={home:'Resumen de la operación: qué pasa ahora y qué requiere atención',workers:'Quién está en la mina, dónde está y si está seguro',env:'Niveles de gases, temperatura y humedad en cada zona',alerts:'Eventos de riesgo que el supervisor debe atender',devices:'Monitores personales: batería, señal y sensores',history:'Registro completo de eventos y reportes exportables',stats:'Resumen visual de alertas y condiciones en el tiempo',sim:'Genera los datos y escenarios de prueba (no hay equipos reales)',gases:'Catálogo de gases: límites, niveles de advertencia y estado',cfg:'Umbrales de demostración, rol de usuario y datos',emg:'Personas en riesgo, acciones y cronología de la emergencia'}[v];
    const gk='minesafe.guide';let gOff=false;try{gOff=localStorage.getItem(gk)==='off'}catch(e){}
    V.guideOpen=!!s.guideShow;V.closeGuide=()=>this.setState({guideShow:false});V.openGuide=()=>this.setState({guideShow:!s.guideShow});
    const nv=x=>()=>this.setState({view:x});
    V.guide=[{n:1,t:'Ver el estado',d:'Revise el plano y los indicadores de esta pantalla.',btn:'Estás aquí',go:()=>{}},{n:2,t:'Provocar un riesgo',d:'En el Simulador, ejecute el escenario 2 (gas peligroso), 3 (SOS) u 8 (sustancia desconocida).',btn:'Ir al Simulador',go:nv('sim')},{n:3,t:'Ver la alerta',d:'Aparece sola en Gestión de alertas, con aviso y sonido.',btn:'Ir a Alertas',go:nv('alerts')},{n:4,t:'Atenderla',d:'Reconozca, asigne responsable, anote acciones y resuelva.',btn:'Abrir alertas',go:nv('alerts')},{n:5,t:'Revisar y exportar',d:'El evento queda en Historial y Estadísticas; exporte un reporte.',btn:'Ir a Reportes',go:()=>this.setState({view:'history',htab:'rep'})}];
    const S=db.sim,stName={running:'En ejecución',paused:'En pausa',stopped:'Detenida'}[S.state];
    V.simLabel='Simulación: '+stName+' · '+S.speed+'x';V.simDot=S.state==='running'?'oklch(0.62 0.14 150)':S.state==='paused'?'oklch(0.8 0.16 85)':'var(--color-neutral-500)';
    V.simToggle=()=>this.setSim(S.state==='running'?'paused':'running');
    V.clock=new Date().toLocaleString('es-PE',{dateStyle:'medium',timeStyle:'medium'});
    V.user=db.cfg.user;V.role=db.cfg.role;
    V.soundTxt=db.cfg.sound?'activado':'apagado';V.soundBg=db.cfg.sound?'var(--ms-primary)':'transparent';V.soundFg=db.cfg.sound?'#fff':'var(--color-text)';
    V.toggleSound=()=>{db.cfg.sound=!db.cfg.sound;if(db.cfg.sound)this.beep();this.save();this.forceUpdate()};
    const unread=db.notifs.filter(n=>!n.read).length;V.bellHas=unread>0;V.bellCount=unread;V.bellOpen=s.bell;
    V.toggleBell=()=>{db.notifs.forEach(n=>n.read=true);this.setState({bell:!s.bell})};
    V.notifs=db.notifs.slice(0,10).map(n=>({text:n.text,when:this.dt(n.ts),c:n.level===0?'var(--color-neutral-500)':this.lv(n.level).c,go:()=>this.openAlert(n.alertId)}));V.notifEmpty=!db.notifs.length;
    V.simBanner=S.state!=='running';V.simBannerText=S.state==='paused'?'Simulación en pausa: las lecturas mostradas dejaron de actualizarse.':'Simulación detenida: los dispositivos figuran sin comunicación y no se muestran lecturas.';
    V.toasts=s.toasts;
    ['Home','Table','Env','Stats','Sim','Cfg'].forEach(k=>V['is'+k]=false);
    V.isEmg=v==='emg';
    if(v==='emg'){
      const ca=act.filter(a=>a.priority===2),ids=new Set(db.zones.filter(z=>this.zL(z)===2).map(z=>z.id));ca.forEach(a=>ids.add(a.zoneId));
      const zl=[...ids],t0=ca.length?Math.min(...ca.map(a=>a.ts)):0,E=db.emg||{};
      const evL=Object.keys(db.evac||{}).map(Number);const ws=db.workers.filter(w=>ids.has(w.zone)||evL.includes(w.lvl)).map(w=>{const d=this.wDev(w),c=d&&this.conn(d),k=w.evacuated?'safe':w.sos?'sos':w.evac?'evac':!c?'none':d.signal<50?'weak':'ok';
        return {w,k,d,cfg:{safe:{n:'Evacuado (a salvo)',L:0},evac:{n:'Evacuando',L:1},sos:{n:'SOS activo',L:2},none:{n:'Sin comunicación',L:-1},weak:{n:'Señal débil',L:1},ok:{n:'Localizado',L:0}}[k]}});
      const cnt=k=>ws.filter(x=>x.k===k).length;
      const A=[['general','Enviar alerta general a la mina','Notifica a todo el personal'],['brigada','Contactar brigada de rescate','Registra el aviso a la brigada'],['ruta','Marcar ruta de evacuación','Registra la ruta activada'],['incid','Registrar incidente formal','Deja constancia en el historial']].concat(evL.length?[['reingreso','Finalizar evacuación y autorizar reingreso','Solo con el nivel declarado seguro']]:[]);
      V.em={active:ca.length>0||evL.length>0,bg:ca.length?'var(--color-accent-800)':'oklch(0.93 0.06 150)',fg:ca.length?'#fff':'oklch(0.3 0.08 150)',
        title:evL.length?'EVACUACIÓN EN CURSO · '+evL.map(l=>this.LEVELS[l-1].name).join(', '):ca.length?'EMERGENCIA ACTIVA · '+zl.join(', '):'Sin emergencia activa',
        sub:ca.length?ca.length+' alerta(s) crítica(s) abiertas desde '+this.dt(t0)+'. Esta pantalla se calcula con los datos del simulador.':'No hay alertas críticas abiertas. Ejecute el escenario 2 o 3 en el Simulador para probar este panel.',
        toAlerts:()=>this.setState({view:'alerts',af:Object.assign({},s.af,{prio:'2',status:''})}),
        tiles:[{label:'Evacuados',value:cnt('safe')+' / '+ws.length,sub:cnt('evac')+' evacuando ahora',c:ws.length&&cnt('safe')===ws.length?'oklch(0.45 0.12 150)':'var(--color-text)'},{label:'En zona',value:ws.length,sub:zl.join(', '),c:'var(--color-text)'},{label:'Localizados',value:cnt('ok')+cnt('weak'),sub:cnt('weak')+' con señal débil',c:'oklch(0.45 0.12 150)'},{label:'SOS activo',value:cnt('sos'),sub:'botón presionado',c:cnt('sos')?'var(--color-accent)':'var(--color-text)'},{label:'Sin comunicación',value:cnt('none'),sub:'ubicación no confirmada',c:cnt('none')?'var(--color-accent)':'var(--color-text)'}],
        workers:ws.sort((a,b)=>b.cfg.L-a.cfg.L).map(x=>{const l=this.lv(x.cfg.L);return {name:x.w.id+' · '+x.w.name,sub:x.w.cargo+' · '+x.w.zone+(x.d?' · '+x.d.id:''),c:l.c,bg:l.bg,fg:l.fg,st:x.cfg.n,last:x.d?'Última señal hace '+this.ago(x.d.lastTs):'Sin dispositivo',go:()=>this.setState({drawer:{k:'worker',id:x.w.id}})}}),
        actions:A.map(a=>{const done=E[a[0]]&&E[a[0]]>=t0;return {label:(done?'✓ ':'')+a[1],note:done?'Ejecutado '+this.tm(E[a[0]]):a[2],dis:cannot||!!done,op:cannot||done?.55:1,bg:done?'var(--color-neutral-200)':'var(--color-bg)',fg:'var(--color-text)',go:()=>this.openModal('emgAct',a[0])}}),
        timeline:db.events.filter(e=>e.ts>=t0&&(e.prio===2||e.type==='sos'||e.type==='supervisor')).slice(-10).reverse().map(e=>({t:this.tm(e.ts),text:e.text}))}}
    V.isHome=v==='home';V.isTable=['workers','devices','gases','alerts','history'].includes(v);V.isEnv=v==='env';V.isStats=v==='stats';V.isSim=v==='sim';V.isCfg=v==='cfg';

    // HOME
    const conW=db.workers.filter(w=>{const d=this.wDev(w);return this.onSite(w)&&d&&this.conn(d)}),opD=db.devices.filter(d=>this.devSt(d).n==='Operativo'),crZ=db.zones.filter(z=>this.zL(z)===2);
    const critA=act.filter(a=>a.priority===2).length;
    V.kpis=[{label:'Registrados',value:db.workers.length,sub:'trabajadores',c:'var(--color-text)',go:()=>this.setState({view:'workers'})},
      {label:'Conectados',value:conW.length,sub:'con comunicación vigente',c:'oklch(0.45 0.12 150)',go:()=>this.setState({view:'workers',wf:Object.assign({},s.wf,{conn:'on'})})},
      {label:'Sin conexión',value:db.workers.length-conW.length,sub:'sin datos actuales',c:db.workers.length-conW.length?'var(--color-neutral-700)':'var(--color-text)',go:()=>this.setState({view:'workers',wf:Object.assign({},s.wf,{conn:'off'})})},
      {label:'Dispositivos operativos',value:opD.length+' / '+db.devices.length,sub:'estado Operativo',c:'var(--color-text)',go:()=>this.setState({view:'devices'})},
      {label:'Alertas activas',value:act.length,sub:critA+' críticas',c:critA?'var(--color-accent)':'var(--color-text)',go:()=>this.setState({view:'alerts'})},
      {label:'Zonas críticas',value:crZ.length,sub:'de '+db.zones.length+' zonas',c:crZ.length?'var(--color-accent)':'var(--color-text)',go:()=>this.setState({view:'env'})}];
    const sp=act.filter(a=>a.priority===1).length,run0=db.sim.state;
    const evK=Object.keys(db.evac||{});
    V.hs=evK.length?{bg:'var(--color-accent-800)',fg:'#fff',title:'EVACUACIÓN EN CURSO · '+evK.map(l=>this.LEVELS[l-1].name).join(', '),sub:'Sustancia no identificada detectada. '+db.workers.filter(w=>w.evacuated).length+' trabajadores a salvo, '+db.workers.filter(w=>w.evac).length+' evacuando.',hasBtn:true,btn:'Abrir panel de emergencia',go:()=>this.setState({view:'emg'})}:critA?{bg:'var(--color-accent-800)',fg:'#fff',title:critA+(critA>1?' alertas críticas requieren atención':' alerta crítica requiere atención'),sub:'Revise el plano: los cuadros rojos son trabajadores en riesgo. Abra la alerta para atenderla.',hasBtn:true,btn:'Abrir panel de emergencia',go:()=>this.setState({view:'emg'})}
      :act.length?{bg:'oklch(0.9 0.12 90)',fg:'var(--color-text)',title:act.length+(act.length>1?' alertas activas':' alerta activa')+' sin resolver',sub:sp+' de advertencia. Sin emergencias críticas por ahora.',hasBtn:true,btn:'Ver alertas',go:()=>this.setState({view:'alerts'})}
      :{bg:'oklch(0.93 0.06 150)',fg:'oklch(0.3 0.08 150)',title:'Operación normal',sub:run0==='running'?'Sin alertas activas. Los datos se actualizan automáticamente.':'Sin alertas activas, pero la simulación no está en ejecución.',hasBtn:run0!=='running',btn:'Iniciar simulación',go:()=>this.setSim('running')};
    V.kpis=[{label:'Trabajadores conectados',value:conW.length+' / '+db.workers.length,sub:(db.workers.length-conW.length)+' sin conexión',c:'var(--color-text)',go:()=>this.setState({view:'workers'})},{label:'Dispositivos operativos',value:opD.length+' / '+db.devices.length,sub:'monitores en línea y sin fallas',c:'var(--color-text)',go:()=>this.setState({view:'devices'})},{label:'Alertas activas',value:act.length,sub:critA+' críticas',c:critA?'var(--color-accent)':'var(--color-text)',go:()=>this.setState({view:'alerts'})},{label:'Zonas críticas',value:crZ.length,sub:'de '+db.zones.length+' zonas',c:crZ.length?'var(--color-accent)':'var(--color-text)',go:()=>this.setState({view:'env'})}];
    V.hTabs=[['alerts','Alertas ('+act.length+')'],['act','Actividad']].map(x=>({label:x[1],go:()=>this.setState({homeTab:x[0]}),bg:s.homeTab===x[0]||(x[0]==='alerts'&&s.homeTab!=='act')?'#fff':'transparent',fg:s.homeTab===x[0]||(x[0]==='alerts'&&s.homeTab!=='act')?'var(--ms-primary)':'var(--color-neutral-700)',sh:s.homeTab===x[0]||(x[0]==='alerts'&&s.homeTab!=='act')?'0 1px 3px rgba(20,35,60,.15)':'none'}));V.tHAl=s.homeTab!=='act';V.tHAc=s.homeTab==='act';
    V.legend=[-1,0,1,2].map(L=>({c:this.lv(L).c,t:L===-1?'Sin comunicación':this.lv(L).n}));
    V.tun=[{x:24,y:190,w:762,h:40}].concat(this.ZONES.map(z=>({x:z.x+z.w/2-12,y:z.top?z.y+z.h:230,w:24,h:z.top?20:20})));
    V.cps=[[150,'PC-1'],[420,'PC-2'],[660,'PC-3']].map(p=>({x:p[0]-6,tx:p[0]-12,l:p[1]}));
    V.mapZones=this.ZONES.filter(z=>z.lvl===s.mapLevel).map(z=>{const zz=this.zn(z.id),L=this.zL(zz),l=this.lv(L),n=db.workers.filter(w=>w.zone===z.id&&!w.evacuated).length;
      return {id:z.id,x:z.x,y:z.y,w:z.w,h:z.h,fill:l.z,stroke:s.zoneMap===z.id?'var(--ms-primary)':L===2?'var(--color-accent)':'var(--color-neutral-400)',sw:s.zoneMap===z.id?3.5:L===2?2.5:1.2,tx:z.x+10,ty:z.y+20,ty2:z.y+36,name:z.id+' · '+z.name.replace(' (restringida)',''),sub:(z.restricted?'Restringida · ':'')+(zz.monitored?'CO '+this.fx('co',zz.gas.co)+' ppm · O₂ '+this.fx('o2',zz.gas.o2)+'% · '+n+' pers.':'Sin monitoreo'),go:()=>{if(!s.mapMode)this.setState({zoneMap:s.zoneMap===z.id?null:z.id})}}});
    V.mapLevels=this.LEVELS.map(l=>{const zs=this.ZONES.filter(z=>z.lvl===l.id),Lm=Math.max(...zs.map(z=>this.zL(this.zn(z.id)))),nw=db.workers.filter(w=>w.lvl===l.id&&!w.evacuated).length,na=act.filter(a=>this.zg(a.zoneId).lvl===l.id).length,sl=s.mapLevel===l.id,lc=this.lv(Lm),ev=!!(db.evac&&db.evac[l.id]);return {label:'−'+l.depth+' m',sub:ev?'EVACUACIÓN':nw+' trab. · '+na+' alertas',c:lc.c,bg:sl?'var(--ms-primary)':'#fff',fg:sl?'#fff':'var(--color-text)',bd:sl?'var(--ms-primary)':ev?'var(--color-accent)':'var(--color-divider)',go:()=>this.setState({mapLevel:l.id,pop:null,zoneMap:null,mapMode:null,draft:[]})}});
    const lvR=(db.routes||[]).filter(r=>r.lvl===s.mapLevel),lvF=(db.refuges||[]).filter(r=>r.lvl===s.mapLevel),evM=!!(db.evac&&db.evac[s.mapLevel]);
    V.mapRoutes=s.mapRt?lvR.map(r=>({d:'M'+r.pts.map(p=>p[0]+' '+p[1]).join(' L'),c:r.active?'oklch(0.62 0.14 150)':'var(--color-neutral-400)',w:evM&&r.active?5:3,dash:r.active?'9 6':'2 6',lx:r.pts[0][0]>700?r.pts[0][0]-150:r.pts[0][0]+8,ly:r.pts[0][1]-8,name:r.name+(r.active?'':' (inactiva)')})):[];
    V.mapRefuges=s.mapRf?lvF.map(f=>{const occ=db.workers.filter(w=>w.lvl===s.mapLevel&&!w.evacuated&&Math.hypot(w.x-f.x,w.y-f.y)<110).length;return {x0:f.x-14,y0:f.y-14,cross:'M'+(f.x-7)+' '+f.y+' L'+(f.x+7)+' '+f.y+' M'+f.x+' '+(f.y-7)+' L'+f.x+' '+(f.y+7),tx:f.x+18,ty:f.y+4,label:f.name+' · cap. '+f.cap+(occ?' · '+occ+' cerca':'')}}):[];
    V.draftD=s.draft.length?'M'+s.draft.map(p=>p[0]+' '+p[1]).join(' L'):'';V.draftPts=s.draft.map(p=>({x:p[0],y:p[1]}));V.mapCur=s.mapMode?'crosshair':'default';
    V.mapClick=e=>{if(!s.mapMode)return;const r=e.currentTarget.getBoundingClientRect(),x=Math.round((e.clientX-r.left)/r.width*810),y=Math.round((e.clientY-r.top)/r.height*430);if(s.mapMode==='refuge')this.openModal('newRefuge',{x,y,lvl:s.mapLevel});else this.setState({draft:s.draft.concat([[x,y]])})};
    const tb=(label,on,go)=>({label,go,bg:on?'var(--ms-primary)':'#fff',fg:on?'#fff':'var(--color-text)',bd:on?'var(--ms-primary)':'var(--color-divider)'});
    V.rtTools=[tb('Rutas de evacuación ('+lvR.length+')',s.mapRt,()=>this.setState({mapRt:!s.mapRt})),tb('Refugios ('+lvF.length+')',s.mapRf,()=>this.setState({mapRf:!s.mapRf})),tb('Registrar ruta',s.mapMode==='route',()=>{if(this.guard())this.setState({mapMode:s.mapMode==='route'?null:'route',draft:[],mapRt:true,pop:null})}),tb('Registrar refugio',s.mapMode==='refuge',()=>{if(this.guard())this.setState({mapMode:s.mapMode==='refuge'?null:'refuge',draft:[],mapRf:true,pop:null})}),tb('Gestionar',s.mapMgr,()=>this.setState({mapMgr:!s.mapMgr}))];
    V.rtLayers=V.rtTools.slice(0,2);V.rtEdit=V.rtTools.slice(2);V.optsOpen=!!s.mapOpts||!!s.mapMode||!!s.mapMgr;V.toggleOpts=()=>this.setState({mapOpts:!s.mapOpts});
    V.hasMode=!!s.mapMode;V.mode={text:s.mapMode==='route'?'Registrando ruta: haga clic en el plano para añadir puntos en orden ('+s.draft.length+' añadidos).':'Registrando refugio: haga clic en el plano donde se ubicará.',hasFin:s.mapMode==='route',finish:()=>{if(s.draft.length<2)return this.toast('Añada al menos 2 puntos a la ruta');this.openModal('newRoute',{})},undo:()=>this.setState({draft:s.draft.slice(0,-1)}),cancel:()=>this.setState({mapMode:null,draft:[]})};
    V.mgrOpen=s.mapMgr;V.mgr={routes:lvR.map(r=>({name:r.name,sub:r.pts.length+' puntos · '+(r.active?'activa':'inactiva'),c:r.active?'oklch(0.62 0.14 150)':'var(--color-neutral-400)',tl:r.active?'Desactivar':'Activar',toggle:()=>{if(!this.guard())return;r.active=!r.active;this.ev('estado','Ruta '+r.name+(r.active?' activada':' desactivada'),{});this.aud('Ruta de evacuación '+(r.active?'activada':'desactivada'),r.name);this.save();this.forceUpdate()},del:()=>{if(!this.guard())return;db.routes=db.routes.filter(x=>x!==r);this.ev('estado','Ruta eliminada: '+r.name,{});this.aud('Eliminar ruta de evacuación',r.name);this.save();this.forceUpdate()}})),noRoutes:!lvR.length,
      refuges:lvF.map(f=>({name:f.name,sub:'capacidad '+f.cap+' personas',del:()=>{if(!this.guard())return;db.refuges=db.refuges.filter(x=>x!==f);this.ev('estado','Refugio eliminado: '+f.name,{});this.aud('Eliminar refugio',f.name);this.save();this.forceUpdate()}})),noRefuges:!lvF.length};
    V.mapEvac=evM;V.exitC=V.mapEvac?'oklch(0.62 0.14 150)':'var(--color-neutral-400)';V.exitT=V.mapEvac?'SALIDA':'POZO';V.evText='orden emitida '+(V.mapEvac?this.tm(db.evac[s.mapLevel].ts):'')+'. Siga la ruta verde hacia la salida.';
    const mf=s.mapF,match=w=>{const L=this.wL(w);return mf==='all'||(mf==='risk'&&L>=1)||(mf==='off'&&L===-1)};
    V.mapWorkers=db.workers.filter(w=>w.lvl===s.mapLevel&&!w.evacuated&&this.onSite(w)).map(w=>{const L=this.wL(w),l=this.lv(L),d=this.wDev(w),stale=!(d&&this.conn(d)),sel=s.pop===w.id,al=act.filter(a=>a.workerId===w.id);return {id:w.id,x:w.x.toFixed(1),y:w.y.toFixed(1),fill:l.c,sel,dash:stale?'3 2':'0',op:sel||match(w)?1:.2,ring:!!al.length,ringC:al.some(a=>a.priority===2&&!a.riskCleared)?'var(--color-accent)':'oklch(0.8 0.16 85)',ringA:al.some(a=>a.status==='Nueva')?'msPulse 1.4s infinite':'none',sos:w.sos,lab:s.mapLab||L>=1||sel,go:()=>{if(!s.mapMode)this.setState({pop:sel?null:w.id})}}});
    const cnt=f=>db.workers.filter(w=>{const L=this.wL(w);return f==='all'||(f==='risk'&&L>=1)||(f==='off'&&L===-1)}).length;
    V.mapFilters=[['all','Todos'],['risk','En riesgo'],['off','Sin comunicación']].map(f=>({label:f[1]+' ('+cnt(f[0])+')',go:()=>this.setState({mapF:f[0]}),bg:mf===f[0]?'var(--ms-primary)':'#fff',fg:mf===f[0]?'#fff':'var(--color-text)',bd:mf===f[0]?'var(--ms-primary)':'var(--color-divider)'}));
    V.toggleLab=()=>this.setState({mapLab:!s.mapLab});V.labBg=s.mapLab?'var(--ms-primary)':'#fff';V.labFg=s.mapLab?'#fff':'var(--color-text)';V.labBd=s.mapLab?'var(--ms-primary)':'var(--color-divider)';
    V.selValue=s.pop||'';V.pickWorker=e=>{const w=this.wk(e.target.value);this.setState({pop:e.target.value||null,mapLevel:w&&!w.evacuated?w.lvl:s.mapLevel})};V.workerOpts=db.workers.map(w=>({v:w.id,l:w.id+' · '+w.name}));
    const zm=s.zoneMap&&this.zn(s.zoneMap);V.hasZs=!!zm;
    if(zm){const g=this.zg(zm.id),L=this.zL(zm),l=this.lv(L),za=act.filter(a=>a.zoneId===zm.id);V.zs={title:zm.id+' · '+g.name+' ('+g.depth+' m)',sub:zm.monitored?'O₂ '+this.fx('o2',zm.gas.o2)+'% · CO '+this.fx('co',zm.gas.co)+' ppm · H₂S '+this.fx('h2s',zm.gas.h2s)+' ppm · LEL '+this.fx('lel',zm.gas.lel)+'% · CO₂ '+this.fx('co2',zm.gas.co2)+' ppm · NO₂ '+this.fx('no2',zm.gas.no2)+' ppm · '+(zm.unk?'SUSTANCIA NO IDENTIFICADA · ':'')+db.workers.filter(w=>w.zone===zm.id&&!w.evacuated).length+' trabajadores · '+za.length+' alertas activas':'Zona sin monitoreo',state:l.n,bg:l.bg,fg:l.fg,go:()=>this.setState({view:'env',zoneSel:zm.id,envLevel:zm.lvl}),close:()=>this.setState({zoneMap:null})}}
    const sw=this.wk(s.pop);V.hasSel=!!sw;V.noSel=!sw;const stb=s.selTab;V.tGas=stb==='gas';V.tDev=stb==='dev';V.tAl=stb==='al';
    if(sw){const d=this.wDev(sw),L=this.wL(sw),l=this.lv(L),c=!!(d&&this.conn(d)),th=db.cfg.thr,sens=['o2','co','h2s','lel'],wa=act.filter(a=>a.workerId===sw.id),allA=db.alerts.filter(a=>a.workerId===sw.id).sort((a,b)=>b.ts-a.ts).slice(0,5);
      let why='Todas las lecturas dentro de los umbrales de demostración.',health='Sin novedades';
      if(L===-2){why='Trabajador '+String(sw.status).toLowerCase()+': fuera de operación, sin monitoreo activo.';health='No aplica'}else if(L===-1){why=d?'Sin comunicación: los datos mostrados no son vigentes.':'Sin dispositivo asignado.';health='No evaluable'}
      else{const bad=sens.filter(k=>d.r&&this.lvl(k,d.r[k])>0).sort((a,b)=>this.lvl(b,d.r[b])-this.lvl(a,d.r[a]));if(bad.length)why=this.GAS[bad[0]].n+' en '+this.fx(bad[0],d.r[bad[0]])+' '+this.GAS[bad[0]].u+' supera el umbral';
        if(bad.includes('o2'))health='Posible falta de oxígeno';else if(bad.length)health='Exposición a '+this.GAS[bad[0]].n+' elevada';else if(db.sim.movement&&sw.still>=db.cfg.immobile)health='Sin movimiento prolongado'}
      if(sw.sos){why='El trabajador presionó el botón SOS.';health='Emergencia reportada'}
      else if(sw.evacuated){why='Llegó a la salida: está a salvo en superficie.';health='A salvo'}
      else if(this.zn(sw.zone)&&this.zn(sw.zone).unk){why='Sustancia no identificada en la zona: evacuación inmediata.';health='Riesgo de intoxicación'}
      else if(sw.evac){why='Orden de evacuación activa: dirigirse a la salida del nivel.'}
      const bt=d?Math.round(d.battery):0,sf=d&&d.sf||{};
      V.selTabs=[['gas','Gases'],['dev','Dispositivo'],['al','Alertas'+(sw?' ('+act.filter(a=>a.workerId===sw.id).length+')':'')]].map(x=>({label:x[1],go:()=>this.setState({selTab:x[0]}),bg:stb===x[0]?'#fff':'transparent',fg:stb===x[0]?'var(--ms-primary)':'var(--color-neutral-700)',sh:stb===x[0]?'0 1px 3px rgba(20,35,60,.15)':'none'}));
      V.sel={dni:sw.dni,emp:sw.contractor,wst:sw.status,avbg:sw.photo?'url('+sw.photo+') center/cover':l.c,side:sw.x>405?'left':'right',c:l.c,ini:sw.photo?'':sw.name.split(' ').map(x=>x[0]).slice(0,2).join(''),name:sw.name,id:sw.id,cargo:sw.cargo,turno:sw.turno,risk:sw.evacuated?'A salvo (evacuado)':sw.sos?'Crítico · SOS':sw.evac?'EVACUANDO · '+l.n:l.n,rbg:l.bg,rfg:l.fg,why,health,zone:sw.zone+(c?'':' (última conocida)'),zoneName:this.zg(sw.zone).name+' · '+this.zg(sw.zone).depth+' m'+(()=>{const rf=(db.refuges||[]).filter(r=>r.lvl===sw.lvl).map(r=>({r,d:Math.hypot(r.x-sw.x,r.y-sw.y)})).sort((a,b)=>a.d-b.d)[0];return sw.evacuated||!rf?'':' · Refugio: '+rf.r.name+' (≈'+Math.round(rf.d*.5)+' m)'})(),
        dev:d?d.id+((sw.devices||[]).length>1?' (principal, +'+((sw.devices||[]).length-1)+' más)':''):'sin asignar',conn:!d?'Sin dispositivo':!d.active?'Desactivado':c?'Conectado':'Desconectado',cbg:c?'oklch(0.93 0.06 150)':'var(--color-neutral-200)',cfg:c?'oklch(0.34 0.09 150)':'var(--color-neutral-800)',
        batt:d?bt+'%':'—',battW:bt,battC:bt<db.cfg.battWarn?'var(--color-accent)':'oklch(0.62 0.14 150)',sig:d&&c?Math.round(d.signal)+'%':'sin señal',sigW:d&&c?Math.round(d.signal):0,
        sensors:sens.map(k=>{const f=d&&sf[k],ok=d&&c&&!f&&d.r&&d.r[k]!=null;return {t:this.GAS[k].n+' '+(f?'falla':ok?'OK':'sin dato'),bg:f?'var(--color-accent-100)':ok?'oklch(0.93 0.06 150)':'var(--color-neutral-200)',fg:f?'var(--color-accent-800)':ok?'oklch(0.34 0.09 150)':'var(--color-neutral-800)'}}),
        upd:d?(c?'Última sincronización: hace '+this.ago(d.lastTs):'DESACTUALIZADO · último dato hace '+this.ago(d.lastTs)):'Sin telemetría',updC:c?'var(--color-neutral-700)':'var(--color-accent-700)',
        gas:sens.map(k=>{const x=d&&d.r?d.r[k]:null,lv=c&&x!=null?this.lvl(k,x):-1,ll=this.lv(lv),q=th[k],u=this.GAS[k].u,xx=c&&x!=null?x:0,pct=k==='o2'?Math.max(0,(21-xx)/(21-q.c)*100):xx/q.c*100;return {n:this.GAS[k].n,val:c?this.fx(k,x):'—',u,pct:Math.min(100,Math.round(lv===-1?0:pct)),bar:lv===2?'var(--color-accent)':lv===1?'oklch(0.8 0.16 85)':'oklch(0.62 0.14 150)',risk:['Sin dato','Seguro','Precaución','Peligro'][lv+1],rbg:lv===-1?'var(--color-neutral-200)':lv===0?'oklch(0.93 0.06 150)':ll.bg,rfg:lv===-1?'var(--color-neutral-800)':lv===0?'oklch(0.34 0.09 150)':ll.fg,max:k==='o2'?q.w+'–'+th.o2hi.w+' %':'hasta '+q.w+' '+u,crit:k==='o2'?'< '+q.c+' %':'≥ '+q.c+' '+u,expo:Math.round((sw.expo||{})[k]||0)+' s'}}),
        nAl:wa.length,noAl:!allA.length,alerts:allA.map(a=>({t:this.TYPES[a.type],st:a.status,c:a.priority===0?'var(--color-neutral-500)':this.lv(a.priority).c,go:()=>this.openAlert(a.id)})),
        map:()=>this.setState({view:'home',pop:sw.id,mapLevel:sw.lvl}),tl:db.events.filter(e=>e.workerId===sw.id&&e.type!=='lectura').slice(-5).reverse().map(e=>({t:this.dt(e.ts),text:e.text})),open:()=>this.setState({drawer:{k:'worker',id:sw.id}}),hist:()=>this.setState({view:'history',htab:'hist',hf:Object.assign({},s.hf,{worker:sw.id})})}}
    const pw=null;V.hasPop=false;
    if(pw){const d=this.wDev(pw),L=this.wL(pw),l=this.lv(L),c=d&&this.conn(d)&&d.r;V.pop={left:(pw.x/810*100).toFixed(2),top:(pw.y/430*100).toFixed(2),tf:pw.x>560?'translate(calc(-100% - 14px),-50%)':'translate(14px,-50%)',name:pw.name,id:pw.id,cargo:pw.cargo,zone:pw.zone+' · '+this.zg(pw.zone).name,gas:c?'O₂ '+this.fx('o2',d.r.o2)+'% · CO '+this.fx('co',d.r.co)+' · H₂S '+this.fx('h2s',d.r.h2s)+' · LEL '+this.fx('lel',d.r.lel):'No disponible',dev:d?d.id+' · '+this.devSt(d).n:'Sin dispositivo',last:d?'hace '+this.ago(d.lastTs):'—',bg:l.bg,fg:l.fg,state:pw.sos?'SOS activo':l.n,open:()=>this.setState({drawer:{k:'worker',id:pw.id}})}}
    V.closePop=()=>this.setState({pop:null});
    const sortA=act.slice().sort((a,b)=>b.priority-a.priority||b.ts-a.ts);
    V.recent=sortA.slice(0,8).map((a,i)=>({title:this.TYPES[a.type]+(a.workerId?' · '+a.workerId:''),sub:a.zoneId+' · '+this.dt(a.ts)+(a.riskCleared?' · riesgo normalizado':''),c:a.priority===0?'var(--color-neutral-500)':this.lv(a.priority).c,st:a.status,delay:(i*.18).toFixed(2),go:()=>this.openAlert(a.id)}));V.noRecent=!sortA.length;
    V.goAlerts=()=>this.setState({view:'alerts'});
    V.activity=db.events.filter(e=>e.type!=='lectura').slice(-8).reverse().map(e=>({t:this.tm(e.ts),text:e.text}));

    // TABLE PAGES
    const tp={title:'',sub:'',actions:[],hasTabs:false,tabs:[],hasChips:false,chips:[],filters:[],cols:[],rows:[],empty:false,foot:'',hasExport:false,hasStats:false,stats:[],split:false,isTbl:true,isCards:false,cards:[],hasSum:false,sum:[],hasPills:false,pills:[],isDevCards:false,dcards:[],hasPer:false,per:[],allSep:()=>{}};
    const finish=()=>{tp.empty=!tp.rows.length;V.tp=tp};
    if(v==='workers'){
      const f=s.wf,q=f.q.toLowerCase(),sc=w=>w.evacuated?'ev':String(this.wL(w)),act2=w=>act.filter(a=>a.workerId===w.id);
      const rank=w=>{const L=this.wL(w);return w.evacuated?4:L===2?0:L===1?1:L===-1?2:3};
      const rows=db.workers.filter(w=>{const d=this.wDev(w),c=!!(d&&this.conn(d));return (!q||(w.id+' '+w.name+' '+w.cargo+' '+w.dni+' '+w.contractor).toLowerCase().includes(q))&&(!f.zone||w.zone===f.zone)&&(!f.lvl||String(w.lvl)===f.lvl)&&(!f.turno||w.turno===f.turno)&&(!f.conn||(f.conn==='on')===c)&&(!f.est||sc(w)===f.est)}).sort((a,b)=>rank(a)-rank(b)||a.id.localeCompare(b.id));
      tp.split=true;tp.title='Monitoreo de trabajadores';tp.sub=rows.length+' de '+db.workers.length+' trabajadores · ordenados por riesgo: primero los que requieren atención';
      tp.actions=[B('Registrar trabajador',()=>this.openModal('newWorker'),{p:true,dis:cannot}),B('Exportar CSV',()=>this.csv('trabajadores',['Código','DNI','Nombre','Cargo','Empresa','Turno','Estado laboral','Zona','Nivel (m)','Dispositivo principal','Estado','Alertas activas'],rows.map(w=>[w.id,w.dni,w.name,w.cargo,w.contractor,w.turno,w.status,w.evacuated?'Superficie':w.zone,w.evacuated?'—':this.zg(w.zone).depth,w.deviceId||'',w.evacuated?'Evacuado':this.lv(this.wL(w)).n,act2(w).length])))];
      const cnt=k=>db.workers.filter(w=>k===''||sc(w)===k).length;
      tp.hasStats=true;tp.stats=[['','Todos','var(--color-text)'],['0','Normal','oklch(0.45 0.12 150)'],['1','Precaución','oklch(0.5 0.12 75)'],['2','Crítico','var(--color-accent-700)'],['-1','Sin comunicación','var(--color-neutral-700)'],['ev','Evacuados','var(--color-neutral-700)']].map(x=>{const on=(f.est||'')===x[0];return {label:x[1],value:cnt(x[0]),c:x[2],bg:on?'var(--color-surface)':'#fff',bd:on?'var(--ms-primary)':'var(--color-divider)',sh:on?'0 0 0 2px var(--ms-primary)':'none',go:()=>this.setF('wf','est',on?'':x[0])}});
      tp.filters=[F('Buscar',f.q,this.hf('wf','q'),{ph:'Código, nombre o cargo',w:'220px'}),F('Nivel',f.lvl||'',this.hf('wf','lvl'),{opts:[{v:'',l:'Todos'}].concat(this.LEVELS.map(l=>({v:String(l.id),l:'−'+l.depth+' m'}))),w:'110px'}),F('Zona actual',f.zone,this.hf('wf','zone'),{opts:zopts}),F('Turno',f.turno,this.hf('wf','turno'),{opts:[{v:'',l:'Todos'},{v:'Mañana',l:'Mañana'},{v:'Tarde',l:'Tarde'},{v:'Noche',l:'Noche'}],w:'120px'}),F('Conectividad',f.conn,this.hf('wf','conn'),{opts:[{v:'',l:'Todas'},{v:'on',l:'Conectados'},{v:'off',l:'Sin conexión'}],w:'140px'})];
      tp.cols=['Trabajador','Cargo y turno','Ubicación','Dispositivo','Estado','Alertas','Última comunicación'];
      tp.rows=rows.map(w=>{const d=this.wDev(w),L=this.wL(w),c=!!(d&&this.conn(d)),al=act2(w),mx=Math.max(-1,...al.map(a=>a.priority)),zg=this.zg(w.zone);
        return {bg:s.pop===w.id?'oklch(0.93 0.04 255)':w.evacuated?'transparent':L===2?'var(--color-accent-100)':L===1?'oklch(0.97 0.04 90)':'transparent',go:()=>this.setState({pop:s.pop===w.id?null:w.id}),cells:[
          C(w.name,{hasAv:true,av:w.photo?'':w.name.split(' ').map(x=>x[0]).slice(0,2).join(''),avbg:w.photo?'url('+w.photo+') center/cover':'oklch(0.45 0.06 '+w.hue+')',fw:'600',hasSub:true,sub:w.id+' · DNI '+w.dni}),
          C(w.cargo,{hasSub:true,sub:'Turno '+w.turno+(w.status!=='Activo'?' · '+w.status:'')}),
          C(w.evacuated?'Superficie':w.zone,{hasSub:true,sub:w.evacuated?'a salvo':zg.name.replace(' (restringida)','')+' · −'+zg.depth+' m'}),
          C(d?d.id+((w.devices||[]).length>1?' +'+((w.devices||[]).length-1):''):'Sin asignar',{hasSub:true,sub:d?'Batería '+Math.round(d.battery)+'% · '+(c?'en línea':'sin señal'):'—'}),
          bdg(!this.onSite(w)?w.status:w.evacuated?'Evacuado':w.sos?'SOS activo':w.evac?'Evacuando':this.lv(L).n,w.evacuated?0:L),
          al.length?bdg(al.length+(al.length>1?' activas':' activa'),mx===2?2:1):C('—'),
          C(d?(c?'hace '+this.ago(d.lastTs):'desactualizado · '+this.ago(d.lastTs)):'—',{fg:d&&!c?'var(--color-accent-700)':'inherit',fw:d&&!c?'600':'400'})]}});
      tp.isCards=true;tp.isTbl=false;
      tp.cards=rows.map(w=>{const d=this.wDev(w),L=this.wL(w),c=!!(d&&this.conn(d)),on=this.onSite(w),sel=s.pop===w.id,zg=this.zg(w.zone),al=act2(w).length;
        const K=w.evacuated?{n:'Evacuado',c:'var(--color-neutral-500)',bg:'var(--color-neutral-200)',fg:'var(--color-neutral-800)'}:!on?{n:w.status,c:'var(--color-neutral-500)',bg:'var(--color-neutral-200)',fg:'var(--color-neutral-800)'}:L===2?{n:w.sos?'SOS':'Emergencia',c:'var(--color-accent)',bg:'var(--color-accent-100)',fg:'var(--color-accent-800)'}:L===1?{n:'Advertencia',c:'oklch(0.72 0.16 80)',bg:'oklch(0.94 0.09 90)',fg:'oklch(0.38 0.09 75)'}:L===-1?{n:'Sin comunicación',c:'var(--color-neutral-500)',bg:'var(--color-neutral-200)',fg:'var(--color-neutral-800)'}:{n:'Normal',c:'oklch(0.62 0.14 150)',bg:'oklch(0.93 0.06 150)',fg:'oklch(0.34 0.09 150)'};
        const bt=d?Math.round(d.battery):null,age=d?Math.round((Date.now()-d.lastTs)/1000):null;
        return {go:()=>this.setState({pop:sel?null:w.id}),ring:K.c,bd:sel?'var(--ms-primary)':K.n==='Emergencia'||K.n==='SOS'?'var(--color-accent)':'var(--color-divider)',sh:sel?'0 0 0 2px var(--ms-primary)':'none',bgc:K.n==='Emergencia'||K.n==='SOS'?'var(--color-accent-100)':'#fff',
          avbg:w.photo?'url('+w.photo+') center/cover':'transparent',ini:w.photo?'':w.name.split(' ').map(x=>x[0]).slice(0,2).join(''),name:w.name,cargo:w.cargo,badge:K.n,bbg:K.bg,bfg:K.fg,
          loc:w.evacuated?'Superficie':'N'+zg.depth+'m · '+zg.name.replace(' (restringida)',''),bat:bt==null?'—':bt+'%',batC:bt==null?'var(--color-neutral-700)':bt<db.cfg.battWarn?'var(--color-accent-700)':bt<50?'oklch(0.5 0.12 75)':'oklch(0.42 0.12 150)',
          sig:!d?'—':c?(age<60?age+'s':Math.floor(age/60)+'m'):'Sin señal',sigC:!d||!c?'var(--color-accent-700)':age<30?'oklch(0.42 0.12 150)':'oklch(0.5 0.12 75)',hasAl:al>0,nAl:al+(al>1?' alertas':' alerta'),id:w.id}});
      tp.foot='Haga clic en una fila para ver su ficha en vivo. El estado se filtra con las tarjetas superiores.';
      finish()}
    if(v==='gases'){const f=s.gf||{q:'',st:''},q=(f.q||'').toLowerCase();const rows=db.gases.filter(g=>(!q||(g.code+' '+g.name+' '+g.formula).toLowerCase().includes(q))&&(!f.st||(g.active?'Activo':'Inactivo')===f.st));
      tp.title='Registro de gases';tp.sub=rows.length+' de '+db.gases.length+' gases registrados · fuente única de límites y niveles de alerta';
      tp.actions=[B('Registrar gas',()=>this.openModal('newGas'),{p:true,dis:cannot})];
      tp.filters=[F('Buscar',f.q||'',this.hf('gf','q'),{ph:'Código, nombre o fórmula',w:'240px'}),F('Estado',f.st||'',this.hf('gf','st'),{opts:[{v:'',l:'Todos'},{v:'Activo',l:'Activo'},{v:'Inactivo',l:'Inactivo'}],w:'140px'})];
      tp.cols=['Código','Gas','Unidad','Límite permitido','Advertencia','Crítico','Prioridad','Medición','Estado'];
      tp.rows=rows.map(g=>({bg:'transparent',go:()=>this.openModal('editGas',g.code),cells:[C(g.code,{hasAv:true,av:'',avbg:g.color,fw:'600'}),C(g.name,{hasSub:true,sub:g.formula,fw:'600'}),C(g.unit),C((g.dir==='min'?'mín. ':'')+g.limit),C((g.dir==='min'?'< ':'≥ ')+g.warn),C((g.dir==='min'?'< ':'≥ ')+g.crit),C(g.priority),C(g.key?(['co2','no2'].includes(g.key)?'Sensor fijo de zona':'Monitor personal'):'Solo catálogo'),bdg(g.active?'Activo':'Inactivo',g.active?0:-1)]}));
      tp.foot='Este módulo solo administra los gases que usa el sistema. No identifica gases desconocidos ni realiza análisis químicos: esa tarea corresponde al personal de seguridad, higiene industrial o laboratorio. Valores de demostración, no certificados. Clic en una fila para editar. Los gases nuevos sin sensor simulado quedan como catálogo.';finish()}
    if(v==='devices'){
      const f=s.df,q=f.q.toLowerCase();
      const PM={all:()=>true,ops:d=>this.devSt(d).n==='Operativo',batt:d=>d.active&&d.battery<db.cfg.battWarn,off:d=>d.active&&!this.conn(d),maint:d=>this.admSt(d)==='En mantenimiento',free:d=>!d.workerId},pk=f.pill||'all',pm=PM[pk];
      const rows=db.devices.filter(d=>pm(d)&&(!q||(d.id+' '+d.model+' '+d.serial+' '+d.qr+' '+nm(d.workerId)).toLowerCase().includes(q))&&(!f.est||this.devSt(d).n===f.est)&&(!f.adm||this.admSt(d)===f.adm));
      tp.title='Dispositivos IoT';tp.sub=rows.length+' de '+db.devices.length+' monitores personales multigás (virtuales)';
      tp.actions=[B('Registrar dispositivo',()=>this.openModal('newDevice'),{p:true,dis:cannot}),B('Exportar CSV',()=>this.csv('dispositivos',['Código','QR','Serie','Tipo','Modelo','Fabricante','Adquisición','Último mantenimiento','Estado','Batería %','Firmware','Trabajador'],rows.map(d=>[d.id,d.qr,d.serial,d.type,d.model,d.manu,d.acquired,d.maintDate,this.admSt(d),Math.round(d.battery),d.fw,d.workerId||''])))];
      tp.filters=[F('Buscar',f.q,this.hf('df','q'),{ph:'Código, modelo o trabajador',w:'240px'}),F('Estado',f.est,this.hf('df','est'),{opts:[{v:'',l:'Todos'}].concat(['Operativo','Batería baja','Sin conexión','Fallo de sensor','Fuera de servicio'].map(x=>({v:x,l:x}))),w:'190px'}),F('Registro',f.adm||'',this.hf('df','adm'),{opts:[{v:'',l:'Todos'}].concat(['Disponible','Asignado','En mantenimiento','Dañado','Fuera de servicio'].map(x=>({v:x,l:x}))),w:'180px'})];
      tp.cols=['Dispositivo','Modelo','Trabajador','Conexión','Batería','Sensores','Zona actual','Última comunicación','Estado','Registro'];
      tp.rows=rows.map(d=>{const st=this.devSt(d),w=this.wk(d.workerId),bad=Object.keys(d.sf||{}).filter(k=>d.sf[k]);return {bg:'transparent',go:()=>this.setState({drawer:{k:'device',id:d.id}}),cells:[C(d.id,{fw:'600',hasSub:true,sub:d.qr+' · '+d.serial}),C(d.model,{hasSub:true,sub:d.type+' · fw '+d.fw}),C(w?w.id+' '+w.name:'Sin asignar'),C(this.conn(d)?'En línea':'Sin señal'),C(Math.round(d.battery)+'%',{fw:d.battery<db.cfg.battWarn?'800':'400',fg:d.battery<db.cfg.battWarn?'var(--color-accent-700)':'inherit'}),C(bad.length?'Fallo: '+bad.map(k=>this.GAS[k].n).join(', '):(d.sensors||[1,2,3,4]).length+'/'+(d.sensors||[1,2,3,4]).length+' OK'),C(w?w.zone:'Almacén'),C('hace '+this.ago(d.lastTs)),bdg(st.n,st.L),bdg(this.admSt(d),this.admL(this.admSt(d)))]}});
      const cn=k=>db.devices.filter(PM[k]).length;
      tp.hasSum=true;tp.sum=[['Total registrados',db.devices.length,'var(--color-neutral-700)','var(--color-divider)'],['Conectados',db.devices.filter(d=>d.active&&this.conn(d)).length,'oklch(0.42 0.12 150)','oklch(0.8 0.08 150)'],['Desconectados',cn('off'),'var(--color-accent-700)','var(--color-accent-300)'],['Batería baja',cn('batt'),'oklch(0.5 0.12 75)','oklch(0.85 0.1 85)'],['En mantenimiento',cn('maint'),'var(--ms-primary)','oklch(0.8 0.07 255)']].map(x=>({label:x[0],value:x[1],c:x[2],bd:x[3]}));
      tp.hasPills=true;tp.pills=[['all','Todos'],['ops','Operativos'],['batt','Batería baja'],['off','Sin señal'],['maint','Mantenimiento'],['free','No asignados']].map(x=>({label:x[1],n:cn(x[0]),go:()=>this.setF('df','pill',x[0]),bg:pk===x[0]?'var(--ms-primary)':'#fff',fg:pk===x[0]?'#fff':'var(--color-text)',bd:pk===x[0]?'var(--ms-primary)':'var(--color-divider)'}));
      tp.isTbl=false;tp.isDevCards=true;
      tp.dcards=rows.map(d=>{const st=this.devSt(d),ad=this.admSt(d),w=this.wk(d.workerId),c=this.conn(d),sg=Math.round(d.signal),zg=w&&!w.evacuated?this.zg(w.zone):null,age=Math.round((Date.now()-d.lastTs)/1000);
        const G='oklch(0.62 0.14 150)',A='oklch(0.78 0.15 80)',Rd='var(--color-accent)',B2='oklch(0.55 0.15 250)',N='var(--color-neutral-500)';
        const K=ad==='En mantenimiento'?{n:'En mantenimiento',c:B2}:ad==='Dañado'?{n:'Dañado',c:Rd}:ad==='Fuera de servicio'?{n:'Fuera de servicio',c:N}:st.n==='Sin conexión'?{n:'Sin comunicación',c:Rd}:st.n==='Operativo'?{n:ad==='Disponible'?'Disponible':'Operativo',c:G}:{n:st.n,c:A};
        const lv=!c?0:sg>=80?4:sg>=60?3:sg>=40?2:1,bt=Math.round(d.battery);
        return {go:()=>this.setState({drawer:{k:'device',id:d.id}}),id:d.id,who:w?w.name:'Sin asignar',badge:K.n,top:K.c,led:K.c,op:ad==='Fuera de servicio'?.6:1,
          bw:bt,bc:bt<db.cfg.battWarn?Rd:bt<50?'oklch(0.55 0.13 75)':G,bat:bt+'%',bars:[1,2,3,4].map(i=>({h:4+i*3,c:i<=lv?(lv>=3?G:lv===2?A:Rd):'var(--color-neutral-300)'})),sig:!c?'Sin señal':['','Débil','Débil','Buena','Excelente'][lv],
          fw:d.fw,tx:age<60?age+'s':age<3600?Math.floor(age/60)+' min':Math.floor(age/3600)+' h',lvl:zg?zg.depth+'m':'—',gal:zg?zg.name.replace(' (restringida)',''):'Almacén'}});
      finish()}
    if(v==='alerts'){
      const f=s.af,q=f.q.toLowerCase();
      const rows=db.alerts.filter(a=>(!q||(a.id+' '+(a.workerId||'')+' '+(a.deviceId||'')+' '+a.desc).toLowerCase().includes(q))&&(f.prio===''||String(a.priority)===f.prio)&&(!f.status||a.status===f.status)&&(!f.type||a.type===f.type))
        .sort((a,b)=>(a.status==='Resuelta')-(b.status==='Resuelta')||(a.status==='Resuelta'?0:b.priority-a.priority)||b.ts-a.ts).slice(0,200);
      tp.title='Gestión de alertas';tp.sub='Las alertas críticas permanecen abiertas hasta que el supervisor las resuelve, aunque el riesgo desaparezca.';
      tp.hasChips=true;tp.chips=['Nueva','Reconocida','En atención','Resuelta'].map(x=>({t:x+' · '+db.alerts.filter(a=>a.status===x).length,bg:this.stc(x).bg,fg:this.stc(x).fg}));
      tp.filters=[F('Buscar',f.q,this.hf('af','q'),{ph:'Código, trabajador, descripción',w:'230px'}),F('Prioridad',f.prio,this.hf('af','prio'),{opts:[{v:'',l:'Todas'},{v:'0',l:'Informativa'},{v:'1',l:'Advertencia'},{v:'2',l:'Crítica'}],w:'140px'}),F('Estado',f.status,this.hf('af','status'),{opts:[{v:'',l:'Todos'}].concat(['Nueva','Reconocida','En atención','Resuelta'].map(x=>({v:x,l:x}))),w:'140px'}),F('Tipo',f.type,this.hf('af','type'),{opts:[{v:'',l:'Todos'}].concat(Object.keys(this.TYPES).map(k=>({v:k,l:this.TYPES[k]}))),w:'230px'})];
      tp.cols=['Código','Fecha y hora','Tipo','Prioridad','Trabajador','Dispositivo','Zona','Descripción','Estado','Responsable'];
      tp.rows=rows.map(a=>{const sc=this.stc(a.status);return {bg:a.status!=='Resuelta'&&a.priority===2?'var(--color-accent-100)':'transparent',go:()=>this.openAlert(a.id),cells:[C(a.id,{fw:'600'}),C(this.dt(a.ts)),C(this.TYPES[a.type]),pbd(a.priority),C(a.workerId||'—'),C(a.deviceId||'—'),C(a.zoneId),C(a.desc+(a.riskCleared&&a.status!=='Resuelta'?' · riesgo normalizado':'')),C(a.status,{bg:sc.bg,fg:sc.fg,pad:'2px 9px',fw:'600'}),C(a.owner||'—')]}});
      tp.foot='Mostrando '+rows.length+' registros (máx. 200).';finish()}
    if(v==='history'){
      const tabs=[['hist','Historial de eventos'],['rep','Reportes'],['aud','Auditoría']];tp.hasTabs=true;tp.tabs=tabs.map(t=>({label:t[1],go:()=>this.setState({htab:t[0]}),bd:s.htab===t[0]?'var(--ms-primary)':'transparent',fg:s.htab===t[0]?'var(--ms-primary)':'var(--color-neutral-700)'}));
      if(s.htab==='hist'){
        const f=s.hf;tp.title='Historial';tp.sub='Lecturas, ubicaciones, conexiones, alertas, SOS, cambios de estado y acciones del supervisor.';
        const from=f.from?new Date(f.from+'T00:00:00').getTime():0,to=f.to?new Date(f.to+'T23:59:59').getTime():Infinity;
        let all=db.events.concat(db.readings.map(r=>({ts:r.ts,type:'lectura',text:r.zoneId+' · O₂ '+r.o2+'% · CO '+r.co+' ppm · H₂S '+r.h2s+' ppm · LEL '+r.lel+'% · '+r.temp+'°C · '+r.hum+'% HR',zoneId:r.zoneId,workerId:null,deviceId:null,prio:null})));
        all=all.filter(e=>e.ts>=from&&e.ts<=to&&(!f.type||e.type===f.type)&&(!f.worker||e.workerId===f.worker)&&(!f.device||e.deviceId===f.device)&&(!f.zone||e.zoneId===f.zone)&&(f.prio===''||String(e.prio)===f.prio)).sort((a,b)=>b.ts-a.ts);
        tp.filters=[F('Desde',f.from,this.hf('hf','from'),{type:'date',w:'150px'}),F('Hasta',f.to,this.hf('hf','to'),{type:'date',w:'150px'}),F('Tipo de evento',f.type,this.hf('hf','type'),{opts:[{v:'',l:'Todos'}].concat(Object.keys(this.EVT).map(k=>({v:k,l:this.EVT[k]}))),w:'180px'}),F('Trabajador',f.worker,this.hf('hf','worker'),{opts:[{v:'',l:'Todos'}].concat(db.workers.map(w=>({v:w.id,l:w.id+' '+w.name}))),w:'200px'}),F('Dispositivo',f.device,this.hf('hf','device'),{opts:[{v:'',l:'Todos'}].concat(db.devices.map(d=>({v:d.id,l:d.id}))),w:'130px'}),F('Zona',f.zone,this.hf('hf','zone'),{opts:zopts,w:'190px'}),F('Prioridad',f.prio,this.hf('hf','prio'),{opts:[{v:'',l:'Todas'},{v:'0',l:'Informativa'},{v:'1',l:'Advertencia'},{v:'2',l:'Crítica'}],w:'130px'})];
        tp.cols=['Fecha y hora','Tipo','Prioridad','Trabajador','Dispositivo','Zona','Detalle'];
        tp.rows=all.slice(0,200).map(e=>({bg:'transparent',go:e.alertId?()=>this.openAlert(e.alertId):()=>{},cells:[C(this.dt(e.ts)+':'+this.pad(new Date(e.ts).getSeconds())),C(this.EVT[e.type],{bg:'var(--color-neutral-200)',pad:'2px 8px',fw:'600'}),e.prio==null?C('—'):pbd(e.prio),C(e.workerId||'—'),C(e.deviceId||'—'),C(e.zoneId||'—'),C(e.text)]}));
        tp.foot='Mostrando '+Math.min(200,all.length)+' de '+all.length+' registros.'}
      else if(s.htab==='aud'){const q=(s.auq||'').toLowerCase(),A=(db.audit||[]).filter(a=>!q||(a.user+' '+a.action+' '+a.detail).toLowerCase().includes(q)).slice().reverse(),AC=['Fecha','Usuario','Rol','Acción','Detalle'],AR=A.map(a=>[this.dt(a.ts),a.user,a.role,a.action,a.detail]);tp.title='Auditoría';tp.sub='Quién hizo qué y cuándo. Cada acción del usuario queda registrada.';tp.filters=[F('Buscar',s.auq||'',e=>this.setState({auq:e.target.value}),{ph:'Usuario, acción o detalle',w:'280px'})];tp.cols=AC;tp.rows=A.slice(0,300).map(a=>({bg:'transparent',go:()=>{},cells:[C(this.dt(a.ts)+':'+this.pad(new Date(a.ts).getSeconds())),C(a.user),C(a.role),C(a.action,{fw:'600'}),C(a.detail)]}));tp.foot=A.length+' acciones registradas.';tp.hasExport=true;tp.csv=()=>this.csv('auditoria',AC,AR);tp.pdf=()=>this.pdf('Auditoría',AC,AR,'Registro completo')}
      else{
        const R=this.report(),p=this.per(),rg=this.dt(p.from)+' a '+this.dt(p.to);
        tp.title='Reportes';tp.sub='Calculados desde alertas, eventos y lecturas almacenadas. Periodo: '+rg;
        tp.filters=[F('Reporte',s.repType,e=>this.setState({repType:e.target.value}),{opts:[['alerts','Alertas por periodo'],['workers','Eventos por trabajador'],['env','Condiciones ambientales por zona'],['devices','Estado de dispositivos'],['wexp','Exposición a gases por trabajador'],['times','Tiempos de atención'],['inc','Incidencias registradas']].map(x=>({v:x[0],l:x[1]})),w:'260px'}),F('Periodo',s.period,e=>this.setState({period:e.target.value}),{opts:[{v:'day',l:'Último día'},{v:'week',l:'Última semana'},{v:'month',l:'Último mes'},{v:'year',l:'Último año'},{v:'custom',l:'Rango personalizado'}],w:'180px'})];
        if(s.repType==='wexp')tp.filters.push(F('Trabajador',s.xw||'',e=>this.setState({xw:e.target.value}),{opts:[{v:'',l:'Todos los trabajadores'}].concat(db.workers.map(w=>({v:w.id,l:w.id+' · '+w.name}))),w:'230px'}),F('Agrupar por',s.xg||'month',e=>this.setState({xg:e.target.value}),{opts:[{v:'day',l:'Día'},{v:'month',l:'Mes'},{v:'year',l:'Año'}],w:'120px'}));
        if(s.period==='custom')tp.filters.push(F('Desde',s.pf,e=>this.setState({pf:e.target.value}),{type:'date',w:'150px'}),F('Hasta',s.pt,e=>this.setState({pt:e.target.value}),{type:'date',w:'150px'}));
        tp.cols=R.cols;tp.rows=R.rows.slice(0,300).map(r=>({bg:'transparent',go:()=>{},cells:r.map(c=>C(c))}));tp.foot=R.title+' · '+R.rows.length+' filas';
        tp.hasExport=true;tp.csv=()=>this.csv('minesafe-'+s.repType,R.cols,R.rows);tp.pdf=()=>this.pdf(R.title,R.cols,R.rows,rg);if(s.repType==='wexp'){const g=s.xg||'month',job=(w,kind)=>{const rr=this.wexpRows(w,g,p);return kind==='csv'?this.csv('exposicion-gases-'+w.id+'-'+g,this.WXC,rr):this.pdf('Exposición a gases · '+w.id+' '+w.name,this.WXC,rr,rg)};tp.hasPer=true;tp.allSep=()=>db.workers.forEach((w,i)=>setTimeout(()=>job(w,'csv'),i*400));tp.per=db.workers.filter(w=>!s.xw||w.id===s.xw).map(w=>({label:w.id+' · '+w.name,n:this.wexpRows(w,g,p).length+' filas',csv:()=>job(w,'csv'),pdf:()=>job(w,'pdf')}))}}
      finish()}

    // ENV
    if(v==='env'){
      const zid=s.zoneSel,z=this.zn(zid),zg=this.zg(zid),zl=this.zL(z),l=this.lv(zl),h=db.hist[zid]||[];
      V.envLevels=this.LEVELS.map(l=>({label:'−'+l.depth+' m',bg:s.envLevel===l.id?'var(--ms-primary)':'#fff',fg:s.envLevel===l.id?'#fff':'var(--color-text)',go:()=>this.setState({envLevel:l.id,zoneSel:this.ZONES.find(z=>z.lvl===l.id).id})}));
      V.zoneList=this.ZONES.filter(g=>g.lvl===s.envLevel).map(g=>{const zz=this.zn(g.id),L=this.zL(zz),ll=this.lv(L);return {id:g.id,name:g.name.replace(' (restringida)',''),sub:zz.monitored?db.workers.filter(w=>w.zone===g.id&&!w.evacuated).length+' trabajadores · CO '+this.fx('co',zz.gas.co)+' ppm':'Sin monitoreo',c:ll.c,fg:ll.fg,state:ll.n,bg:g.id===zid?'var(--color-surface)':'transparent',go:()=>this.setState({zoneSel:g.id})}});
      const ws=db.workers.filter(w=>w.zone===zid&&!w.evacuated),za=act.filter(a=>a.zoneId===zid);
      V.ez={title:zid+' · '+zg.name,sub:zg.depth+' m de profundidad · '+(zg.restricted?'Zona restringida · ':'')+'Última actualización: '+(h.length?this.tm(h[h.length-1].t):'—')+' · '+ws.length+' trabajadores',bg:l.bg,fg:l.fg,state:l.n,
        workers:ws.map(w=>{const L=this.wL(w),ll=this.lv(L);return {name:w.id+' · '+w.name,bg:ll.bg,fg:ll.fg,st:w.sos?'SOS':ll.n,go:()=>this.setState({drawer:{k:'worker',id:w.id}})}}),noWorkers:!ws.length,
        alerts:za.map(a=>({t:this.TYPES[a.type]+(a.workerId?' · '+a.workerId:''),st:a.status,c:a.priority===0?'var(--color-neutral-500)':this.lv(a.priority).c,go:()=>this.openAlert(a.id)})),noAlerts:!za.length};
      V.gcards=['o2','co','h2s','lel','co2','no2','unk','temp','hum'].map(k=>{if(k==='unk')return {n:'Sust. no identificada',val:z.monitored?(z.unk?'DETECTADA':'No detectada'):'—',u:'',fg:z.unk?'var(--color-accent-800)':'var(--color-text)',bg:z.unk?'var(--color-accent-100)':'#fff',max:'ninguna',risk:z.monitored?(z.unk?'EVACUAR':'Seguro'):'Sin dato',rbg:z.unk?'var(--color-accent)':'oklch(0.93 0.06 150)',rfg:z.unk?'#fff':'oklch(0.34 0.09 150)',trend:z.unk?'detector fijo de zona':'sin firma anómala',sel:'0px',go:()=>{}};const x=k==='temp'?z.temp:k==='hum'?z.hum:z.gas[k],L=z.monitored?(k==='temp'||k==='hum'?0:this.lvl(k,x)):-1,ll=this.lv(L),old=h.length>8?h[h.length-8][k]:x,dlt=x-old,th=Math.abs(dlt)<(k==='o2'?.03:.4);
        return {n:this.GAS[k].n,val:z.monitored?this.fx(k,x):'—',u:this.GAS[k].u,fg:L>0?ll.fg:'var(--color-text)',bg:L>0?ll.bg:'#fff',max:['o2','co','h2s','lel','co2','no2'].includes(k)?(k==='o2'?db.cfg.thr.o2.w+'–'+db.cfg.thr.o2hi.w+' %':'hasta '+db.cfg.thr[k].w+' '+this.GAS[k].u):'—',risk:!['o2','co','h2s','lel','co2','no2'].includes(k)?'':!z.monitored?'Sin dato':['Seguro','Precaución','Peligro'][L],rbg:L>0?ll.bg:'oklch(0.93 0.06 150)',rfg:L>0?ll.fg:'oklch(0.34 0.09 150)',trend:z.monitored?(th?'→ estable':dlt>0?'↑ en aumento':'↓ en descenso'):'sin información',sel:s.envVar===k?'-4px':'0px',go:()=>this.setState({envVar:k})}});
      {const KS=['o2','co','h2s','lel','co2','no2','unk','temp','hum'],all=V.gcards.map((g,i)=>{const k=KS[i],sel=s.envVar===k,isG=i<6;let pct=0,bar='oklch(0.62 0.14 150)',crit='',gdot='var(--color-neutral-400)';
        if(isG){const q=db.cfg.thr[k],x=k==='o2'?z.gas.o2:z.gas[k],Lx=z.monitored?this.lvl(k,x):-1,gg=this.gr(k);pct=Math.max(0,Math.min(100,Math.round(k==='o2'?(21-x)/(21-q.c)*100:x/q.c*100)));bar=Lx===2?'var(--color-accent)':Lx===1?'oklch(0.78 0.15 80)':'oklch(0.62 0.14 150)';crit=k==='o2'?'< '+q.c+' %':'≥ '+q.c+' '+this.GAS[k].u;gdot=gg?gg.color:gdot}
        return Object.assign({},g,{pct:z.monitored?pct:0,bar,crit,gdot,bd:sel&&k!=='unk'?'var(--ms-primary)':'var(--color-divider)',sh:sel&&k!=='unk'?'0 0 0 1px var(--ms-primary)':'0 1px 2px rgba(20,35,60,.05)',vs:k==='unk'?'20px':'30px',hasChip:isG||k==='unk'})});
        V.gcards=all.slice(0,6);V.xcards=all.slice(6)}
      const k=s.envVar,vals=h.map(p=>p[k]),th=[];if(['o2','co','h2s','lel','co2','no2'].includes(k)){const t=db.cfg.thr[k];th.push({v:t.w,c:'oklch(0.7 0.16 85)'},{v:t.c,c:'var(--color-accent)'})}
      const ch=this.lineChart([{vals,color:'var(--color-text)'}],th);
      V.lc={title:this.GAS[k].n+' en '+zid+' ('+this.GAS[k].u+')',note:'Mín '+ch.lo.toFixed(1)+' · Máx '+ch.hi.toFixed(1)+(th.length?' · líneas: advertencia y crítico (demostración)':''),paths:ch.paths,grid:ch.grid,thr:ch.thr,legend:[{c:'var(--color-text)',t:zid+' (últimos '+vals.length+' ciclos)'}]}}

    // STATS
    if(v==='stats'){
      const p=this.per(),len=p.to-p.from,A=db.alerts.filter(a=>a.ts>=p.from&&a.ts<=p.to),PA=db.alerts.filter(a=>a.ts>=p.from-len&&a.ts<p.from);
      V.periodBtns=[['day','Día'],['week','Semana'],['month','Mes'],['custom','Rango']].map(x=>({label:x[1],go:()=>this.setState({period:x[0]}),bg:s.period===x[0]?'var(--ms-primary)':'transparent',fg:s.period===x[0]?'#fff':'var(--color-text)'}));
      V.isCustom=s.period==='custom';V.pFrom=s.pf;V.pTo=s.pt;V.setFrom=e=>this.setState({pf:e.target.value});V.setTo=e=>this.setState({pt:e.target.value});
      const avg=(arr)=>arr.length?Math.round(arr.reduce((a,b)=>a+b,0)/arr.length/60000):null;
      const ack=avg(A.filter(a=>a.ackAt).map(a=>a.ackAt-a.ts)),res=avg(A.filter(a=>a.resolvedAt).map(a=>a.resolvedAt-a.ts));
      const dl=(a,b)=>{if(!b)return {t:a?'+'+a+' vs. periodo anterior':'sin cambio',c:'var(--color-neutral-700)'};const d=Math.round((a-b)/b*100);return {t:(d>0?'▲ ':d<0?'▼ ':'= ')+Math.abs(d)+'% vs. periodo anterior',c:d>0?'var(--color-accent-700)':d<0?'oklch(0.4 0.1 150)':'var(--color-neutral-700)'}};
      const d1=dl(A.length,PA.length),cr=A.filter(a=>a.priority===2).length,crP=PA.filter(a=>a.priority===2).length,d2=dl(cr,crP);
      const conn=db.sim.conn.n?Math.round(db.sim.conn.ok/db.sim.conn.n*100):100;
      const fa=A.filter(a=>['offline','battery','sensor'].includes(a.type)),fm={};fa.forEach(a=>{if(a.deviceId)fm[a.deviceId]=(fm[a.deviceId]||0)+1});
      const zr=db.readings.filter(r=>r.ts>=p.from&&r.ts<=p.to&&r.co!=null),zavg=zr.length?(zr.reduce((a,b)=>a+b.co,0)/zr.length).toFixed(1):'—';
      const byZ=this.ZONES.map(z=>({l:z.id+' · '+z.name.replace(' (restringida)','').slice(0,16),n:A.filter(a=>a.zoneId===z.id).length})).sort((a,b)=>b.n-a.n).slice(0,8),mz=Math.max(1,...byZ.map(x=>x.n));
      const byT=Object.keys(this.TYPES).map(k=>({l:this.TYPES[k],n:A.filter(a=>a.type===k).length})),mt=Math.max(1,...byT.map(x=>x.n));
      const pr=[0,1,2].map(i=>({l:this.PRIO[i],n:A.filter(a=>a.priority===i).length,c:i===0?'var(--color-neutral-400)':i===1?'oklch(0.8 0.16 85)':'var(--color-accent)'}));let acc=0,tot=A.length||1;
      const stops=pr.map(x=>{const a=acc/tot*100;acc+=x.n;return x.c+' '+a+'% '+(acc/tot*100)+'%'}).join(',');
      const hourly=s.period==='day',nb=hourly?24:Math.min(60,Math.max(1,Math.ceil(len/864e5))),bs=len/nb,bk=new Array(nb).fill(0);A.forEach(a=>{const i=Math.min(nb-1,Math.floor((a.ts-p.from)/bs));bk[i]++});const mb=Math.max(1,...bk);
      const bands=['00–04','04–08','08–12','12–16','16–20','20–24'],hm=this.LEVELS.map(z=>({l:z.name,cells:bands.map((b,bi)=>A.filter(a=>this.zg(a.zoneId).lvl===z.id&&Math.floor(new Date(a.ts).getHours()/4)===bi).length)})),mh=Math.max(1,...[].concat(...hm.map(r=>r.cells)));
      const sv=s.stVar,zc=['oklch(0.5 0.14 25)','oklch(0.5 0.14 250)','oklch(0.5 0.14 150)','oklch(0.5 0.14 310)','oklch(0.5 0.14 80)','oklch(0.4 0.02 60)'];
      const series=this.LEVELS.map((z,i)=>{const bkt=Array.from({length:40},()=>[]);db.readings.filter(r=>this.zg(r.zoneId).lvl===z.id&&r.ts>=p.from&&r.ts<=p.to).forEach(r=>{bkt[Math.min(39,Math.floor((r.ts-p.from)/len*40))].push(r[sv])});return {vals:bkt.map(b=>b.length?b.reduce((a,c)=>a+c,0)/b.length:null),color:zc[i]}});
      const ch=this.lineChart(series);
      V.stVar=sv;V.setStVar=e=>this.setState({stVar:e.target.value});V.varOpts=Object.keys(this.GAS).map(k=>({v:k,l:this.GAS[k].n+' ('+this.GAS[k].u+')'}));
      V.st={range:this.dt(p.from)+' a '+this.dt(p.to)+' · calculado desde '+A.length+' alertas almacenadas',total:A.length,
        kpis:[{label:'Alertas en el periodo',value:A.length,sub:d1.t,dc:d1.c},{label:'Críticas',value:cr,sub:d2.t,dc:d2.c},{label:'Reconocimiento promedio',value:ack==null?'—':ack+' min',sub:'desde la generación',dc:'var(--color-neutral-700)'},{label:'Resolución promedio',value:res==null?'—':res+' min',sub:'desde la generación',dc:'var(--color-neutral-700)'},{label:'Conectividad',value:conn+'%',sub:'sesión actual, dispositivos asignados',dc:'var(--color-neutral-700)'},{label:'CO promedio',value:zavg+' ppm',sub:'lecturas del periodo (todas las zonas)',dc:'var(--color-neutral-700)'},{label:'Dispositivos con fallas',value:Object.keys(fm).length,sub:fa.length+' eventos de falla',dc:'var(--color-neutral-700)'},{label:'Alertas activas hoy',value:act.length,sub:'pendientes de resolución',dc:'var(--color-neutral-700)'}],
        timeline:bk.map((n,i)=>({h:n/mb*100,title:this.dt(p.from+i*bs)+': '+n+' alertas'})),tlFrom:this.dt(p.from),tlTo:this.dt(p.to),
        byZone:byZ.map(x=>({l:x.l,n:x.n,w:x.n/mz*100,c:x.n===mz&&x.n>0?'var(--color-accent)':'var(--ms-primary)'})),byType:byT.map(x=>({l:x.l,n:x.n,w:x.n/mt*100})),
        prio:pr,donut:A.length?'conic-gradient('+stops+')':'var(--color-neutral-300)',
        lc:{paths:ch.paths,grid:ch.grid,legend:this.LEVELS.map((z,i)=>({c:zc[i],t:z.name})),note:this.GAS[sv].n+' · promedio por intervalo · mín '+ch.lo.toFixed(1)+' máx '+ch.hi.toFixed(1)},
        bands,heat:hm.map(r=>({l:r.l,cells:r.cells.map(n=>({n,bg:n?'color-mix(in srgb, var(--color-accent) '+Math.round(12+n/mh*78)+'%, var(--color-bg))':'var(--color-surface)',fg:n/mh>.6?'#fff':'var(--color-text)'}))})),
        faulty:Object.keys(fm).sort((a,b)=>fm[b]-fm[a]).slice(0,6).map(id=>{const d=this.dv(id);return {id,who:d&&d.workerId?nm(d.workerId):'—',n:fm[id]}}),noFaulty:!Object.keys(fm).length}}

    // SIM
    if(v==='sim'){
      const run=S.state==='running',ctl=[B('Iniciar simulación',()=>{if(!this.guard())return;if(S.state==='stopped'){db.devices.forEach(d=>{d.lastTick=db.tick})}this.setSim('running')},{p:true,dis:S.state!=='stopped'||cannot}),B('Pausar',()=>this.guard()&&this.setSim('paused'),{dis:!run||cannot}),B('Reanudar',()=>this.guard()&&this.setSim('running'),{dis:S.state!=='paused'||cannot}),B('Detener',()=>this.guard()&&this.setSim('stopped'),{dis:S.state==='stopped'||cannot,red:true}),B('Reiniciar escenario',()=>this.restartScn(),{dis:cannot})];
      const sc=s.scn,wo=db.workers.map(w=>({v:w.id,l:w.id+' · '+w.name})),spd=[1,2,5,10].map(x=>({v:String(x),l:x+'x'}));
      const dsc=['','Todos los dispositivos envían datos dentro de rangos normales.','Aumenta progresivamente un gas en la zona elegida hasta superar el umbral.','El trabajador elegido presiona SOS: alerta crítica y marcador destacado en el mapa.','Se interrumpe el dispositivo del trabajador; queda el último dato desactualizado.','La batería del dispositivo desciende hasta activar la advertencia.','El sensor del gas elegido deja de entregar lectura válida.','El trabajador recorre tres zonas por los túneles; se registran los cambios de zona.','Un detector fijo registra una sustancia no identificada: alerta crítica y evacuación automática de todo el nivel.'];
      const nn=['','Operación normal','Concentración peligrosa de gases','Emergencia SOS','Pérdida de comunicación','Batería baja','Fallo de sensor','Desplazamiento de trabajador','Sustancia desconocida (evacuación)'];
      const fl=[F('Intervalo de generación',String(S.interval),e=>{S.interval=+e.target.value;this.loop();this.save();this.forceUpdate()},{opts:[1000,2000,3000,5000].map(x=>({v:String(x),l:x/1000+' s'})),span:'1'}),F('Velocidad',String(S.speed),e=>{S.speed=+e.target.value;this.loop();this.save();this.forceUpdate()},{opts:spd,span:'1'}),
        F('Trabajadores virtuales',String(s.simW),e=>this.setState({simW:e.target.value}),{type:'number',min:1,max:60,span:'1'}),F('Dispositivos',String(s.simD),e=>this.setState({simD:e.target.value}),{type:'number',min:1,max:70,span:'1'}),
        F('O₂ base (%)',String(S.base.o2),e=>{S.base.o2=+e.target.value;this.save()},{type:'number',step:'0.1',min:15,max:21,span:'1'}),F('CO base (ppm)',String(S.base.co),e=>{S.base.co=+e.target.value;this.save()},{type:'number',step:'1',min:0,max:60,span:'1'}),
        F('Consumo de batería (x)',String(S.drain),e=>{S.drain=+e.target.value||1;this.save()},{type:'number',step:'1',min:1,max:50,span:'1'}),F('Pérdida de paquetes (%)',String(Math.round(S.loss*100)),e=>{S.loss=Math.max(0,Math.min(90,+e.target.value))/100;this.save()},{type:'number',step:'5',min:0,max:90,span:'1'}),
        F('Movimiento de trabajadores',S.movement,e=>{S.movement=e.target.checked;this.save();this.forceUpdate()},{type:'check',span:'1'})];
      this.ZONES.forEach(z=>{const zz=this.zn(z.id);fl.push(F('Monitorear '+z.id,zz.monitored,e=>{zz.monitored=e.target.checked;this.ev('estado','Zona '+z.id+(zz.monitored?' monitoreada':' sin monitoreo'),{zoneId:z.id});this.save();this.forceUpdate()},{type:'check',span:'1'}))});
      V.sm={state:stName,tick:db.tick,every:(S.interval/S.speed/1000).toFixed(1)+' s',ctl,fields:fl,counts:db.workers.length+' trabajadores · '+db.devices.length+' dispositivos actualmente',
        apply:()=>this.applyCounts(),
        params:[F('Trabajador objetivo',sc.worker,e=>this.setState({scn:Object.assign({},sc,{worker:e.target.value})}),{opts:wo}),F('Zona (escenarios 2 y 8)',sc.zone,e=>this.setState({scn:Object.assign({},sc,{zone:e.target.value})}),{opts:this.ZONES.map(z=>({v:z.id,l:z.id+' · '+z.name.replace(' (restringida)','')}))}),F('Gas (escenarios 2 y 6)',sc.gas,e=>this.setState({scn:Object.assign({},sc,{gas:e.target.value})}),{opts:['o2','co','h2s','lel','co2','no2'].map(k=>({v:k,l:this.GAS[k].n}))})],
        scns:[1,2,3,4,5,6,7,8].map(n=>({n,title:nn[n],desc:dsc[n],bg:S.scn===n?'var(--color-surface)':'transparent',btn:S.scn===n?'Ejecutar de nuevo':'Ejecutar',bbg:S.scn===n?'var(--ms-primary)':'transparent',bfg:S.scn===n?'#fff':'var(--color-text)',go:()=>this.runScn(n)})),
        log:db.log.slice().reverse().slice(0,70).map(l=>({t:l.t,text:l.text,c:l.kind==='evt'?'oklch(0.85 0.14 90)':'var(--color-neutral-200)'}))}}

    // CONFIG
    if(v==='cfg'){
      const t=db.cfg.thr,lock=!this.admin(),rows=[['o2','Oxígeno O₂ (mínimo, %)'],['co','Monóxido de carbono CO (ppm)'],['h2s','Sulfuro de hidrógeno H₂S (ppm)'],['lel','Gas combustible (% LEL)'],['co2','CO₂ (ppm, sensor fijo)'],['no2','NO₂ (ppm, sensor fijo)']];
      V.cf={lock,lockOp:lock?.45:1,thr:rows.map(r=>({label:r[1],w:t[r[0]].w,c:t[r[0]].c,onW:e=>{this.gr(r[0]).warn=+e.target.value;this.syncThr(db);this.aud('Umbral de advertencia '+r[0],e.target.value);this.save();this.forceUpdate()},onC:e=>{this.gr(r[0]).crit=+e.target.value;this.syncThr(db);this.aud('Umbral crítico '+r[0],e.target.value);this.save();this.forceUpdate()}})),
        thrNote:lock?'Solo el rol Administrador puede modificar umbrales y parámetros.':'Para O₂ el umbral es un mínimo (menor valor = más grave); para el resto, un máximo. Parámetros de demostración, no certificados. Son los mismos valores del módulo Registro de gases.',
        other:[{label:'Batería baja (%)',v:db.cfg.battWarn,on:e=>{db.cfg.battWarn=+e.target.value;this.save()}},{label:'Ciclos sin dato para marcar sin conexión',v:db.cfg.stale,on:e=>{db.cfg.stale=Math.max(1,+e.target.value);this.save()}},{label:'Ciclos de inmovilidad para alertar',v:db.cfg.immobile,on:e=>{db.cfg.immobile=Math.max(1,+e.target.value);this.save()}},{label:'Tiempo de exposición para alertar (s simulados)',v:db.cfg.expoMax,on:e=>{db.cfg.expoMax=Math.max(5,+e.target.value);this.aud('Cambio de tiempo de exposición',e.target.value);this.save()}}],
        role:db.cfg.role,setRole:e=>{this.aud('Cambio de rol',db.cfg.role+' → '+e.target.value);db.cfg.role=e.target.value;this.save();this.forceUpdate()},roles:['Administrador','Supervisor','Observador'].map(x=>({v:x,l:x})),
        perms:[{r:'Administrador',d:'Todo: umbrales, simulador, gestión de alertas y datos.'},{r:'Supervisor',d:'Gestiona alertas, trabajadores, dispositivos y simulador.'},{r:'Observador',d:'Solo lectura. Acciones bloqueadas en la interfaz.'}],
        stats:db.alerts.length+' alertas · '+db.events.length+' eventos · '+db.readings.length+' lecturas almacenadas en este navegador.',
        reset:()=>{if(!this.admin())return;localStorage.removeItem('minesafe.v2');this.db=this.seed();this.setState({drawer:null,pop:null,toasts:[]});this.loop();this.forceUpdate()}}}

    // DRAWER
    const dr=s.drawer;V.drawerOpen=!!dr;V.closeDrawer=()=>this.setState({drawer:null});
    const D={title:'',badge:'',bg:'var(--color-neutral-200)',fg:'var(--color-text)',sub:'',hasNotice:false,notice:'',nbg:'',nfg:'',info:[],hasGas:false,hasSteps:false,steps:[],gas:[],gasTitle:'',gasNote:'',hasForm:false,actions:[],sections:[],tlTitle:'Línea de tiempo',timeline:[],noTl:false};
    const gasCells=(r,stale)=>['o2','co','h2s','lel'].map(k=>{const x=r?r[k]:null,L=r&&!stale?this.lvl(k,x):-1,l=this.lv(L);return {n:this.GAS[k].n,val:this.fx(k,x),u:this.GAS[k].u,bg:stale||x==null?'var(--color-neutral-200)':L>0?l.bg:'#fff',fg:stale||x==null?'var(--color-neutral-700)':L>0?l.fg:'var(--color-text)'}});
    if(dr&&dr.k==='worker'){const w=this.wk(dr.id);if(w){const d=this.wDev(w),L=this.wL(w),l=this.lv(L),c=d&&this.conn(d);
      D.title=w.name;D.badge=w.sos?'SOS activo':l.n;D.bg=l.bg;D.fg=l.fg;D.sub=w.id+' · '+w.cargo+' · '+w.contractor;
      const st=d?this.devSt(d):null,alst=db.alerts.filter(x=>x.workerId===w.id),RW=o=>Object.assign({hasB1:false,hasB2:false,b1:'',b2:'',go1:()=>{},go2:()=>{}},o);
      D.info=[{k:'Código',v:w.id},{k:'DNI',v:w.dni},{k:'Cargo',v:w.cargo},{k:'Empresa contratista',v:w.contractor},{k:'Turno',v:w.turno},{k:'Estado laboral',v:w.status},{k:'Fecha de ingreso',v:this.fd(w.entry)},{k:'Grupo sanguíneo',v:w.blood},{k:'Alergias u observaciones',v:w.allergies||'—'},{k:'Contacto de emergencia',v:w.emerg.name+' · '+w.emerg.phone},{k:'Certificaciones',v:w.certs.map(k=>k==='E'?'Zonas restringidas':'Nivel −'+this.LEVELS[+k[1]-1].depth+' m').join(', ')||'Ninguna'},{k:'Zona asignada',v:w.area+' · '+this.zg(w.area).name},{k:'Zona actual',v:(w.evacuated?'Superficie (evacuado)':w.zone+' · '+this.zg(w.zone).depth+' m')+(c?'':' (última conocida)')},{k:'Dispositivo principal',v:d?d.id+' ('+this.admSt(d)+')':'Sin asignar'},{k:'Funcionamiento',v:st?st.n:'—'},{k:'Batería',v:d?Math.round(d.battery)+'%':'—'},{k:'Intensidad de señal',v:d&&c?Math.round(d.signal)+'%':'sin señal'},{k:'Estado de comunicación',v:d?(c?'En línea':'Sin comunicación'):'—'},{k:'Última sincronización',v:d?this.dt(d.lastTs)+' (hace '+this.ago(d.lastTs)+')':'—'},{k:'Sensores',v:d?(Object.keys(d.sf||{}).some(k=>d.sf[k])?'Fallo en '+Object.keys(d.sf).filter(k=>d.sf[k]).map(k=>this.GAS[k].n).join(', '):d.sensors.length+'/'+d.sensors.length+' operativos'):'—'}];
      D.hasGas=true;D.gasTitle='Condiciones ambientales del trabajador';D.gas=gasCells(d&&d.r,d&&!c);D.gasNote=!d?'Sin dispositivo asignado: no hay lecturas.':c?'Lectura vigente.':'DESACTUALIZADO: último dato recibido hace '+this.ago(d.lastTs)+'. No representa la condición actual.';
      if(w.sos){D.hasNotice=true;D.notice='SOS activo: resuelva la alerta asociada para cerrar la emergencia.';D.nbg='var(--color-accent)';D.nfg='#fff'}
      D.actions=[B('Ver en mapa',()=>this.setState({view:'home',pop:w.id,drawer:null})),B('Editar',()=>this.openModal('editWorker',w.id),{dis:cannot}),B('Asignar dispositivo',()=>this.openModal('assignDev',w.id),{p:!d,dis:cannot||!this.freeDevs().length}),B('Reporte de gases (CSV)',()=>this.csv('exposicion-gases-'+w.id,this.WXC,this.wexpRows(w,'month',{from:Date.now()-365*864e5,to:Date.now()}))),B('Reporte de gases (PDF)',()=>this.pdf('Exposición a gases · '+w.id+' '+w.name,this.WXC,this.wexpRows(w,'month',{from:Date.now()-365*864e5,to:Date.now()}),'Últimos 12 meses (mensual)')),B('Exportar historial CSV',()=>this.csv('historial-'+w.id,['Fecha','Tipo','Detalle'],db.events.filter(e=>e.workerId===w.id&&e.type!=='lectura').map(e=>[this.dt(e.ts),this.EVT[e.type],e.text]))),B('Alertas del trabajador',()=>this.setState({view:'alerts',drawer:null,af:Object.assign({},s.af,{q:w.id})}))];
      const wxr=this.wexpRows(w,'month',{from:Date.now()-365*864e5,to:Date.now()}),wxg={};wxr.forEach(r=>{(wxg[r[1]]=wxg[r[1]]||[]).push(r)});const ex=Object.keys(w.expo||{}).filter(k=>w.expo[k]>0).map(k=>this.GAS[k].n+' '+Math.round(w.expo[k])+' s').join(', '),flt=[];[...new Set(w.devHist.map(h=>h.did))].forEach(id=>{const x=this.dv(id);if(x)x.faults.forEach(f=>flt.push({ts:f.ts,text:id+': '+f.text}))});
      D.sections=[{title:'Dispositivos asignados',empty:!w.devices.length,emptyText:'Sin dispositivos asignados.',rows:w.devices.map(id=>{const x=this.dv(id),sx=this.devSt(x),pr=id===w.deviceId;return RW({t:pr?'PRINCIPAL':'Secundario',text:id+' · '+sx.n+' · batería '+Math.round(x.battery)+'% · señal '+(this.conn(x)?Math.round(x.signal)+'%':'—'),hasB1:!pr,b1:'Hacer principal',go1:()=>this.makePrimary(w.id,id),hasB2:true,b2:'Quitar',go2:()=>this.unassign(w.id,id)})})},
        {title:'Exposición a gases',empty:false,emptyText:'',rows:[RW({t:'Ahora',text:ex||'Sin exposición por encima del límite permitido.'})].concat((w.expoLog||[]).slice(-6).reverse().map(x=>RW({t:this.dt(x.ts),text:this.GAS[x.gas].n+' '+(x.conc!=null?this.fx(x.gas,x.conc)+' '+this.GAS[x.gas].u:'')+' · exposición '+x.secs+' s'})))},
        {title:'Exposición mensual a gases (12 meses)',empty:!wxr.length,emptyText:'Sin datos de exposición.',rows:Object.keys(wxg).slice(0,6).map(b=>RW({t:b,text:wxg[b].map(r=>r[2]+' '+r[3]+' (pico '+r[4]+', '+r[5]+' min sobre el límite)').join(' · ')}))},
        {title:'Historial de dispositivos',empty:!w.devHist.length,emptyText:'Sin historial.',rows:w.devHist.slice().reverse().map(h=>RW({t:this.dt(h.from),text:h.did+' asignado'+(h.to?' hasta '+this.dt(h.to):' (vigente)')}))},
        {title:'Historial de alertas ('+alst.length+')',empty:!alst.length,emptyText:'Sin alertas registradas.',rows:alst.slice().sort((x,y)=>y.ts-x.ts).slice(0,8).map(x=>RW({t:this.dt(x.ts),text:x.id+' · '+this.TYPES[x.type]+' · '+this.PRIO[x.priority]+' · '+x.status,hasB1:true,b1:'Abrir',go1:()=>this.openAlert(x.id)}))},
        {title:'Fallas de dispositivos',empty:!flt.length,emptyText:'Sin fallas registradas.',rows:flt.sort((x,y)=>y.ts-x.ts).slice(0,6).map(x=>RW({t:this.dt(x.ts),text:x.text}))}];
      D.tlTitle='Cambios de área y eventos';D.timeline=db.events.filter(e=>e.workerId===w.id&&e.type!=='lectura').slice(-14).reverse().map(e=>({t:this.dt(e.ts),text:e.text}));D.noTl=!D.timeline.length}}
    if(dr&&dr.k==='device'){const d=this.dv(dr.id);if(d){const st=this.devSt(d),l=this.lv(st.L),w=this.wk(d.workerId),c=this.conn(d);
      D.title=d.id;D.badge=st.n+' · '+this.admSt(d);D.bg=l.bg;D.fg=l.fg;D.sub=d.model;
      const cur=d.assigns.find(x=>!x.to),RW=o=>Object.assign({hasB1:false,hasB2:false,b1:'',b2:'',go1:()=>{},go2:()=>{}},o);
      D.info=[{k:'Código QR / barras',v:d.qr},{k:'Número de serie',v:d.serial},{k:'Tipo',v:d.type},{k:'Modelo',v:d.model},{k:'Fabricante',v:d.manu},{k:'Fecha de adquisición',v:this.fd(d.acquired)},{k:'Último mantenimiento',v:this.fd(d.maintDate)},{k:'Estado de registro',v:this.admSt(d)},{k:'Versión de firmware',v:d.fw},{k:'Sensores incorporados',v:d.sensors.join(', ')},{k:'Trabajador asignado',v:w?w.id+' · '+w.name+(w.deviceId===d.id?' (principal)':' (secundario)'):'Sin asignar'},{k:'Asignado desde',v:cur?this.dt(cur.from):'—'},{k:'Zona actual',v:w?w.zone:'Almacén'},{k:'Batería',v:Math.round(d.battery)+'%'},{k:'Intensidad de señal',v:c?Math.round(d.signal)+'%':'sin señal'},{k:'Estado de comunicación',v:c?'En línea':'Sin comunicación'},{k:'Última sincronización',v:this.dt(d.lastTs)+' (hace '+this.ago(d.lastTs)+')'},{k:'Estado de sensores',v:Object.keys(d.sf||{}).some(k=>d.sf[k])?'Fallo: '+Object.keys(d.sf).filter(k=>d.sf[k]).map(k=>this.GAS[k].n).join(', '):'Todos operativos'},{k:'Funcionamiento',v:st.n},{k:'Observaciones',v:d.obs||'—'}];
      D.hasGas=true;D.gasTitle='Última telemetría';D.gas=gasCells(d.r,!c);D.gasNote=c?'Telemetría vigente.':'DESACTUALIZADO: sin comunicación, mostrando último dato conocido.';
      D.actions=[B(d.active?'Desactivar':'Activar',()=>this.toggleDev(d.id),{dis:cannot}),B('Editar',()=>this.openModal('editDevice',d.id),{dis:cannot}),w?B('Desasignar trabajador',()=>this.unassign(w.id,d.id),{dis:cannot}):B('Asignar trabajador',()=>this.openModal('assignWorker',d.id),{p:true,dis:cannot||this.admSt(d)!=='Disponible'})];if(w)D.actions.push(B('Ver trabajador',()=>this.setState({drawer:{k:'worker',id:w.id}})));D.actions.push(B('Registrar mantenimiento',()=>this.openModal('maint',d.id),{dis:cannot}));
      D.sections=[{title:'Historial de asignaciones',empty:!d.assigns.length,emptyText:'Nunca asignado.',rows:d.assigns.slice().reverse().map(x=>RW({t:this.dt(x.from),text:x.wid+' '+(this.wk(x.wid)?this.wk(x.wid).name:'')+(x.to?' hasta '+this.dt(x.to):' (vigente)')}))},{title:'Historial de mantenimientos',empty:!d.maint.length,emptyText:'Sin mantenimientos.',rows:d.maint.slice().reverse().map(x=>RW({t:this.dt(x.ts),text:x.text}))},{title:'Advertencias enviadas al dispositivo',empty:!d.msgs.length,emptyText:'Sin advertencias enviadas.',rows:d.msgs.slice().reverse().slice(0,6).map(x=>RW({t:this.dt(x.ts),text:x.text}))}];D.tlTitle='Historial de fallas';D.timeline=d.faults.slice().reverse().slice(0,12).map(f=>({t:this.dt(f.ts),text:f.text+(f.open?' (en curso)':'')}));D.noTl=!D.timeline.length}}
    if(dr&&dr.k==='alert'){const a=this.alert(dr.id);if(a){const pc=this.pb(a.priority),sc=this.stc(a.status),w=this.wk(a.workerId),open=a.status!=='Resuelta',ob=s.ob;
      D.hasSteps=true;{const st=['Nueva','Reconocida','En atención','Resuelta'],ix=st.indexOf(a.status);D.steps=st.map((l,i)=>({l,bg:i<=ix?'var(--ms-primary)':'var(--color-neutral-200)',fg:i===ix?'var(--color-text)':'var(--color-neutral-700)',fw:i===ix?'800':'400'}))}D.title=a.id+' · '+this.TYPES[a.type];D.badge=this.PRIO[a.priority]+' · '+a.status;D.bg=pc.bg;D.fg=pc.fg;D.sub=a.desc;
      if(open&&a.riskCleared){D.hasNotice=true;D.notice='La condición de riesgo ya no se detecta, pero la alerta sigue abierta hasta que un supervisor la gestione.';D.nbg='oklch(0.94 0.09 90)';D.nfg='oklch(0.3 0.08 75)'}
      D.info=[{k:'Fecha y hora',v:this.dt(a.ts)},{k:'Estado',v:a.status},{k:'Trabajador',v:w?a.workerId+' · '+w.name:'—'},{k:'Dispositivo',v:a.deviceId||'—'},{k:'Zona',v:a.zoneId+' · '+this.zg(a.zoneId).name},{k:'Responsable',v:a.owner||'Sin asignar'},{k:'Reconocida',v:a.ackAt?this.dt(a.ackAt)+' ('+Math.round((a.ackAt-a.ts)/60000)+' min)':'—'},{k:'Resuelta',v:a.resolvedAt?this.dt(a.resolvedAt):'—'}];
      {const g=a.gas&&this.gr(a.gas),rd=a.reading;D.info.push({k:'Hora exacta',v:new Date(a.ts).toLocaleString('es-PE',{dateStyle:'short',timeStyle:'medium'})});if(g)D.info.push({k:'Gas detectado',v:g.name+' ('+g.formula+')'},{k:'Concentración',v:rd&&rd[a.gas]!=null?this.fx(a.gas,rd[a.gas])+' '+g.unit:'—'},{k:'Tiempo de exposición',v:a.expoSec!=null?a.expoSec+' s':'—'})}
      if(a.reading){D.hasGas=true;D.gasTitle='Lectura que originó la alerta · '+this.tm(a.reading.at);D.gas=gasCells(a.reading,false);D.gasNote=a.gas?'Variable en evento: '+this.GAS[a.gas].n:''}
      D.hasForm=open;D.owner=ob.owner;D.owners=[{v:'',l:'Sin asignar'}].concat(this.OWNERS.map(x=>({v:x,l:x})));D.obs=ob.obs;D.formErr=ob.err;
      D.setOwner=e=>{if(!this.guard())return;a.owner=e.target.value;this.addAct(a,db.cfg.user,'Responsable asignado: '+(a.owner||'ninguno'));this.ev('supervisor',a.id+': responsable '+(a.owner||'ninguno'),{alertId:a.id,workerId:a.workerId,deviceId:a.deviceId,zoneId:a.zoneId});this.setState({ob:Object.assign({},ob,{owner:a.owner})});this.save()};
      D.setObs=e=>this.setState({ob:Object.assign({},ob,{obs:e.target.value,err:''})});
      if(open){D.actions=[B('Reconocer',()=>this.doAlert(a.id,'ack'),{p:a.status==='Nueva',dis:cannot||a.status!=='Nueva'}),B('Registrar observación',()=>this.doAlert(a.id,'note'),{dis:cannot}),B('Pasar a En atención',()=>this.doAlert(a.id,'att'),{p:a.status==='Reconocida',dis:cannot||a.status==='En atención'}),B('Resolver y cerrar',()=>this.doAlert(a.id,'res'),{p:a.status==='En atención',dis:cannot})]}
      D.timeline=a.actions.slice().reverse().map(x=>({t:this.dt(x.ts),text:x.by+': '+x.text}));D.noTl=!D.timeline.length;D.tlTitle='Atención y acciones'}}
    V.dr=D;

    // MODAL
    const m=s.modal;V.hasModal=!!m;
    if(m){const mv=m.vals,G=(l,k,o)=>F(l,mv[k],e=>this.setMv(k,e.target.value),o),areaO=this.ZONES.map(z=>({v:z.id,l:z.id+' · '+z.name})),cg=this.CARGOS.map(x=>({v:x,l:x})),tu=['Mañana','Tarde','Noche'].map(x=>({v:x,l:x}));
      const GC=(l,k,o)=>F(l,!!mv[k],e=>this.setMv(k,e.target.checked),Object.assign({type:'check'},o)),free=this.freeDevs(),yo=l=>l.map(x=>({v:x,l:x}));
      const fileH=e=>{const f=e.target.files[0];if(!f)return;const img=new Image(),u=URL.createObjectURL(f);img.onload=()=>{const c=document.createElement('canvas');c.width=c.height=96;const x=c.getContext('2d'),q=Math.min(img.width,img.height);x.drawImage(img,(img.width-q)/2,(img.height-q)/2,q,q,0,0,96,96);this.setMv('photo',c.toDataURL('image/jpeg',.7));URL.revokeObjectURL(u)};img.src=u};
      const WF=ed=>{const f=[G('Nombres y apellidos','name',{ph:'Nombre completo (ficticio)',span:'1/-1'}),G('DNI','dni',{ph:'8 dígitos'}),G('Cargo','cargo',{opts:cg}),G('Empresa contratista','contractor',{opts:yo(this.CONTR)}),G('Área o zona de trabajo','area',{opts:areaO}),G('Turno','turno',{opts:tu}),G('Fecha de ingreso','entry',{type:'date'}),G('Estado','status',{opts:yo(['Activo','Inactivo','Suspendido','Vacaciones'])}),G('Contacto de emergencia (nombre)','en'),G('Contacto de emergencia (teléfono)','ep'),G('Grupo sanguíneo','blood',{opts:yo(this.BLOOD)}),G('Alergias u observaciones','allergies'),GC('Certificado: nivel −350 m','cN1'),GC('Certificado: nivel −450 m','cN2'),GC('Certificado: nivel −550 m','cN3'),GC('Autorizado: zonas restringidas','cE'),F('Fotografía (opcional)',null,fileH,{type:'file',hint:mv.photo?'Fotografía cargada':'Sin fotografía',span:'1/-1'})];
        if(!ed)f.push(G('Dispositivo principal','dev',{opts:[{v:'',l:'Sin dispositivo'}].concat(free)}),G('Dispositivo secundario (opcional)','dev2',{opts:[{v:'',l:'Ninguno'}].concat(free)}));return f};
      const DF=()=>[G('Código QR / barras (vacío = automático)','qr'),G('Número de serie','serial'),G('Tipo de dispositivo','type',{opts:yo(['Monitor personal multigás','Monitor personal con baliza'])}),G('Modelo','model',{opts:yo(['MSC-G4 Multigás (simulado)','MSC-G4 Pro Multigás (simulado)'])}),G('Fabricante','manu'),G('Versión de firmware','fw'),G('Fecha de adquisición','acquired',{type:'date'}),G('Último mantenimiento','maintDate',{type:'date'}),G('Estado','adm',{opts:yo(['Disponible','En mantenimiento','Dañado'])}),G('Batería (%)','battery',{type:'number'}),GC('Sensor O₂','s0'),GC('Sensor CO','s1'),GC('Sensor H₂S','s2'),GC('Sensor gas combustible (LEL)','s3'),G('Observaciones','obs',{span:'1/-1'})];
      const GF=()=>[G('Código del gas','code'),G('Nombre','name'),G('Fórmula química','formula'),G('Unidad de medida','unit'),G('Descripción','desc',{span:'1/-1'}),G('Límite permitido de exposición','limit',{type:'number'}),G('Nivel de advertencia','warn',{type:'number'}),G('Nivel crítico','crit',{type:'number'}),G('Color de identificación','color',{opts:yo(Object.keys(this.COLORS))}),G('Nivel de prioridad','priority',{opts:yo(['Alta','Media','Baja'])}),G('Estado','status',{opts:yo(['Activo','Inactivo'])}),G('Observaciones','obs',{span:'1/-1'})];
      const EL={general:'Enviar alerta general a la mina',brigada:'Contactar brigada de rescate',ruta:'Marcar ruta de evacuación',incid:'Registrar incidente formal',reingreso:'Finalizar evacuación y autorizar reingreso'};
      const T={newRefuge:['Registrar refugio','Registrar',[G('Nombre','name'),G('Capacidad (personas)','cap',{type:'number'})]],newRoute:['Registrar ruta de evacuación','Registrar',[G('Nombre','name')]],emgAct:['Confirmar: '+EL[m.id],'Confirmar acción',[]],newWorker:['Registrar trabajador','Registrar',WF(false)],editWorker:['Editar trabajador','Guardar',WF(true)],
        assignDev:['Asignar dispositivo','Asignar',[G('Dispositivo disponible','dev',{opts:free.length?free:[{v:'',l:'No hay dispositivos disponibles'}],span:'1/-1'}),GC('Establecer como dispositivo principal','primary',{span:'1/-1'})]],
        assignWorker:['Asignar trabajador','Asignar',[G('Trabajador','worker',{opts:db.workers.filter(w=>this.onSite(w)).map(w=>({v:w.id,l:w.id+' · '+w.name+(w.deviceId?' (ya tiene dispositivo)':'')})),span:'1/-1'}),GC('Establecer como dispositivo principal del trabajador','primary',{span:'1/-1'})]],
        newDevice:['Registrar dispositivo','Registrar',DF()],editDevice:['Editar dispositivo','Guardar',DF()],
        maint:['Registrar mantenimiento','Registrar',[G('Fecha','date',{type:'date'}),G('Estado resultante','adm',{opts:yo(['Disponible','En mantenimiento'])}),G('Trabajos realizados','text',{span:'1/-1'})]],
        newGas:['Registrar gas','Registrar',GF()],editGas:['Editar gas','Guardar',GF()]}[m.kind];
      V.md={title:T[0],ok:T[1],fields:T[2],err:m.err}}
    V.closeModal=()=>this.setState({modal:null});V.submitModal=()=>this.submitModal();
    return V}

  emgDo(k){
    const db=this.db,ca=db.alerts.filter(a=>a.status!=='Resuelta'&&a.priority===2),a0=ca[0];db.emg=db.emg||{};db.emg[k]=Date.now();this.aud('Acción de emergencia',k);if(k==='reingreso')this.endEvac();
    const tx={general:'Alerta general enviada a todo el personal',brigada:'Brigada de rescate contactada',ruta:'Ruta de evacuación marcada',incid:'Incidente formal registrado',reingreso:'Evacuación finalizada y reingreso autorizado'}[k]+' por '+db.cfg.user;
    this.ev('supervisor',tx,{alertId:a0&&a0.id,zoneId:a0&&a0.zoneId,prio:2});
    if(k==='general'&&a0){db.notifs.unshift({id:db.seq.notif++,ts:Date.now(),text:'ALERTA GENERAL: emergencia en '+a0.zoneId+'. Siga el protocolo de evacuación.',alertId:a0.id,level:2,read:false});this.beep&&db.cfg.sound&&this.beep()}
    this.toast(tx,'var(--color-accent)')}
  applyCounts(){
    if(!this.guard())return;const db=this.db,s=this.state,nw=Math.max(1,Math.min(60,+s.simW||1)),nd=Math.max(1,Math.min(70,+s.simD||1)),rnd=Math.random,pick=l=>l[Math.floor(rnd()*l.length)];
    let idn=Math.max(...db.workers.map(w=>+w.id.slice(3)),0),dn=Math.max(...db.devices.map(d=>+d.id.slice(4)),0);
    while(db.devices.length<nd){dn++;const d=this.mkDevice(dn,Math.round(50+rnd()*48));d.lastTick=db.tick;db.devices.push(d)}
    while(db.workers.length<nw){idn++;const w=this.mkWorker(idn,rnd,pick,db.workers.length);db.workers.push(w);let d=db.devices.find(x=>!x.workerId);if(!d){dn++;d=this.mkDevice(dn,Math.round(50+rnd()*48));d.lastTick=db.tick;db.devices.push(d)}w.deviceId=d.id;d.workerId=w.id}
    while(db.workers.length>nw){const w=db.workers.pop(),d=this.dv(w.deviceId);if(d)d.workerId=null}
    while(db.devices.length>nd){const i=db.devices.map(d=>d.workerId).lastIndexOf(null);if(i<0)break;db.devices.splice(i,1)}
    this.migrate(db);this.ev('estado','Simulador reconfigurado: '+db.workers.length+' trabajadores y '+db.devices.length+' dispositivos',{});this.save();this.setState({simW:db.workers.length,simD:db.devices.length});this.forceUpdate()}
}

export default Component;

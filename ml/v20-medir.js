// decisões do Mestre em todas as mesas reais, por grupo de versão
const fs=require('fs'),R=process.cwd()+'/plataforma/';require(R+'mestre-tabela.js');
const M=require(R+'mestre.js'),Mesa=require(R+'mesa.js'),wq=M.wq;
const all=JSON.parse(fs.readFileSync(process.argv[2])).filter(s=>!/teste/i.test(s.apelido||''));
const orig=M.decide;let D;M.decide=(v,r,m)=>{const a=orig(v,r,m);if(v.kind=='normal'&&v.phase!='reveal'){let p=null;try{p=M.conta(v).p}catch(e){}const pl=v.rounds[v.roundIdx]&&v.rounds[v.roundIdx].plays[1];D.push({no:v.handNo,ph:v.phase,a:a.type,p,sc:[...v.score],val:v.value,pend:v.pending&&v.pending.level,ri:v.roundIdx,res:v.results.map(x=>x),ult:v.hand.length==0,mt:pl&&!pl.cov&&pl.c?M.s14(pl.c,v.manilha):null,ini:0,h3:v.hand.length==3&&v.roundIdx==0&&!pl})}return a};
const W=(a,b)=>a>=12?1:b>=12?0:wq(a,b);
const T={};const add=(g,k,o)=>{const t=((T[g]=T[g]||{})[k]=T[g][k]||{n:0,run:0,acc:0,win:0,d:0,d2:0});t.n++;for(const x in o)t[x]+=o[x];};
const G=mv=>mv==20?'v20':mv==12?'v12':mv>=15&&mv<=17?null:'outras';
const last=[];
for(const s of all){const g=G(s.mv||1);if(!g)continue;D=[];let m;try{m=Mesa.montar(s)}catch(e){continue}
 const H=m.g.record.hands;add(g,'partidas',{win:m.g.over&&m.g.matchWinner==1?1:0,acc:m.g.over?1:0});
 for(const h of H){if(h.kind!='normal'||!h.how)continue;const ds=D.filter(d=>d.no==h.no);if(!ds.length)continue;add(g,'maos',{win:h.winner==1?1:0});
  const sc=ds[0].sc,x=h.winner==null?0:h.points,fim=h.winner==1?W(sc[1]+x,sc[0]):h.winner==0?W(sc[1],sc[0]+x):W(sc[1],sc[0]);
  const f=ds.find(d=>d.h3);if(f&&f.p!=null)add(g,'forca inicial',{d:f.p,d2:f.p*f.p});
  const evs=h.events;let ri=0;const rs=evs.map((e,i)=>[e,i]).filter(([e])=>e.t=='raise'&&e.p==1);
  if(rs.length)add(g,'maos com pedido',{});
  ds.filter(d=>d.a=='raise').forEach((d,i)=>{const [e,j]=rs[i]||[];if(!e)return;const nx=evs.slice(j+1).find(z=>z.p===0&&['run','accept','raise'].includes(z.t));const r=nx?nx.t:'?';
   const lose=W(sc[1],sc[0]+d.val),delta=fim-lose;const lv=e.level>=6?'6+':'truco';const c=d.p===0?'0%':d.p<.3?'<30%':d.p<.6?'30-60%':'60%+';
   add(g,'PEDE '+lv+' '+c,{run:r=='run'?1:0,acc:r!='run'?1:0,win:h.winner==1?1:0,d:delta,d2:delta*delta});
   if(d.ph=='response')add(g,'REAUMENTA na resposta '+(d.ult?'(ult carta na mesa) ':'')+(d.p<.6?'p<60':'p60+'),{run:r=='run'?1:0,acc:r!='run'?1:0,win:h.winner==1?1:0,d:fim-W(sc[1],sc[0]+d.val),d2:(fim-W(sc[1],sc[0]+d.val))**2});
  });
  ds.filter(d=>d.ph=='response').forEach(d=>{const cor=W(sc[1],sc[0]+d.val),delta=d.a=='run'?0:fim-cor;const c=d.p<.3?'<30%':d.p<.6?'30-60%':'60%+';
   add(g,'RESP '+(d.pend>=6?'6+':'truco')+' '+c,{run:d.a=='run'?1:0,acc:d.a!='run'?1:0,win:d.a!='run'&&h.winner==1?1:0,d:delta,d2:delta*delta});
   if(d.ult&&d.mt!=null)add(g,'ULT na mesa '+(d.mt>=10?'manilha':d.mt>=8?'2/3':d.mt>=5?'J-K-A':'4-7,Q'),{run:d.a=='run'?1:0,acc:d.a!='run'?1:0,win:d.a!='run'&&h.winner==1?1:0,d:delta,d2:delta*delta});});
 }}
for(const g of ['v20','v12','outras']){console.log('\n== '+g);const n=T[g].maos.n;for(const k of Object.keys(T[g]).sort()){const t=T[g][k];console.log(k.padEnd(48),'n',String(t.n).padStart(5),(100*t.n/n).toFixed(1).padStart(6)+'/100m','corre',t.run,'segue',t.acc,'ganhou',t.win,'ganho/lance',(t.d/t.n).toFixed(3),'±'+(1.96*Math.sqrt(Math.max(0,t.d2/t.n-(t.d/t.n)**2)/t.n)).toFixed(3),'total',t.d.toFixed(2))}}

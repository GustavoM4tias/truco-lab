// contra gente simulada: pagar x correr quando a minha ultima carta está à vista, por placar dele
const fs=require('fs'),R=process.cwd()+'/plataforma/';require(R+'mestre-tabela.js');const M=require(R+'mestre.js'),E=require(R+'engine.js'),H=require(process.cwd()+'/ml/humano.js'),W=(a,b)=>a>=12?1:b>=12?0:M.wq(a,b);
const w=JSON.parse(fs.readFileSync('dados/v2/gente-ht.json')),T0=Date.now(),T={};let n=0;
while(Date.now()-T0<45000){const k=process.argv[2]+'u'+n++;const g=new E.Game({seed:k,firstMao:n&1}).start(),r=E.rngFrom(E.sha256('a'+k)),o=H.criar(w,E.rngFrom(E.sha256('b'+k))),mem=M.newMem(null);let P=null;
 const fecha=()=>{if(P){const t=T[P.k]=T[P.k]||[0,0,0,0];t[0]++;if(P.pg){t[1]++;const h=g.h.rec;if(h.winner==1)t[2]++;t[3]+=(h.winner==1?W(P.s[1]+h.points,P.s[0]):W(P.s[1],P.s[0]+h.points))-W(P.s[1],P.s[0]+P.v)}}P=null};
 while(!g.over){if(g.h.phase=='handover'){fecha();g.act(0,{type:'next'});continue}const p=g.h.turn,v=g.viewFor(p);let a=p?M.decide(v,r,mem):o.decide(v);if(!g.isLegal(p,a))a=g.legal(p)[0];
  if(p&&v.kind=='normal'&&v.phase=='response'&&!v.hand.length&&v.pending.level==3){P={k:'adv '+(v.score[0]>=11?11:v.score[0]>=9?v.score[0]:v.score[0]>=6?'6-8':'0-5'),pg:a.type!='run',s:[...v.score],v:v.value}}g.act(p,a)}fecha()}
fs.writeFileSync(process.argv[3],JSON.stringify({n,T}));

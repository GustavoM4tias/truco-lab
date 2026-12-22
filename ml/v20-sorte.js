// sorte das cartas: chance de partida depois da mão, com as cartas que vieram x com cartas quaisquer (mesmo placar), jogando a 2.0 contra gente simulada
const fs=require('fs'),R=process.cwd()+'/plataforma/';require(R+'mestre-tabela.js');const M=require(R+'mestre.js'),E=require(R+'engine.js'),H=require(process.cwd()+'/ml/humano.js');
const w=JSON.parse(fs.readFileSync('dados/v2/gente-ht.json')),J=JSON.parse(fs.readFileSync(process.argv[2])),part=+process.argv[3],N=+process.argv[4],T0=Date.now();
const W=(a,b)=>a>=12?1:b>=12?0:M.wq(a,b),out=[];
function sim(sc,mao,vira,cartas,seed){const rng=E.rngFrom(E.sha256(seed));let d=E.shuffle(E.makeDeck(),rng).map(c=>c.id);let vi=d[0],mi=d.slice(1,4),op=d.slice(4,7);
 if(vira){const u=new Set([vira,...cartas]);op=d.filter(c=>!u.has(c)).slice(0,3);vi=vira;mi=cartas}
 const g=new E.Game({seed,firstMao:mao,dealFn:()=>({hands:[op,mi],vira:vi})});g.score[0]=sc[0];g.score[1]=sc[1];g.start();const r=E.rngFrom(E.sha256('a'+seed)),o=H.criar(w,E.rngFrom(E.sha256('b'+seed))),mem=M.newMem(null);
 let k=0;while(!g.over&&g.h.phase!='handover'&&k++<60){const p=g.h.turn,v=g.viewFor(p);let a=p?M.decide(v,r,mem):o.decide(v);if(!g.isLegal(p,a))a=g.legal(p)[0];g.act(p,a)}
 return W(g.score[1],g.score[0])}
let idx=0;J.forEach((m,mi)=>{let sc=[0,0];for(const h of m.hands){const c=m.maos[h.no-1];if(idx++%3===part){let a=0,b=0;for(let i=0;i<N;i++){const s=mi+'-'+h.no+'-'+i;a+=sim(sc,h.mao,c.vira,c.cartas,s);b+=sim(sc,h.mao,null,null,s+'x')}
 const f=h.winner==null?sc:h.winner==1?[sc[0],sc[1]+h.points]:[sc[0]+h.points,sc[1]];out.push([mi+1,h.no,a/N,b/N,W(f[1],f[0])])}
 if(h.winner!=null)sc[h.winner]+=h.points}});
fs.writeFileSync(process.argv[5],JSON.stringify(out));console.log(out.length,Date.now()-T0,'ms');

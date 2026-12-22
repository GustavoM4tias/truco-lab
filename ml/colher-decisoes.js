/* Uso: node ml/colher-decisoes.js <pasta do motor> <mesas.json> <parte> <partes> <saida.json>. Para mesas da 13 em diante, use a pasta da etiqueta arquivo-site-21.3. */
// decisoes reais do Mestre nas situacoes candidatas + o que aconteceu de verdade na mao
const fs=require('fs'),[,,P,arq,pt,np,sai]=process.argv;require(P+'/mestre-tabela.js');const E=require(P+'/engine.js'),M=require(P+'/mestre.js'),Mesa=require(P+'/mesa.js'),wq=M.wq;
const L=JSON.parse(fs.readFileSync(arq)).filter(s=>{const v=s.mv||1;return(v<=14||v===18||v===19)&&!/teste/i.test(s.apelido||'')}).filter((_,i)=>i%np==pt),o=[];
const res=(rs,x)=>{const r=rs.concat([x]);const w=[0,1].map(p=>r.filter(z=>z===p).length);if(w[0]>1||w[1]>1)return w[0]>1?0:1;if(r.includes('t')&&r.some(z=>z!=='t'))return r.find(z=>z!=='t');if(r.length===3&&r.every(z=>z==='t'))return 't';return null};
for(const s of L){const D=[],od=M.decide;M.decide=(v,rng,mem)=>{const kind=v.phase==='response'?'resp':v.phase==='turn'?'turn':0;let x=null;
 if(kind&&v.kind==='normal'){const c=M.certainty(v),me=v.me,op=1-me;if(!c.win&&!c.lose){const nv=v.pending?v.pending.level:null,livre=v.score[op]+v.value<12;
  if(livre&&(kind==='resp'||v.canRaise)){const mt=v.rounds[v.roundIdx].plays[me];let pw=null;
   if(kind==='resp'&&mt&&!mt.cov){const ms=M.s14(mt.c,v.manilha),kn=new Set([v.vira.id]);v.rounds.forEach(r=>r.plays.forEach(p=>p&&p.c&&kn.add(p.c.id)));const dec=res(v.results,me)!==null&&res(v.results,op)!==null;if(!v.hand.length||dec){let w=0,n=0;for(const k of E.makeDeck()){if(kn.has(k.id))continue;const y=M.s14(k,v.manilha),z=res(v.results,ms>y?me:y>ms?op:'t');n++;if(z===me)w++;else if(z===null)w+=.5}pw=w/n}}
   const interessa=kind==='resp'?(pw!==null||nv>=6||true):(v.value>=3||v.roundIdx===2);
   if(interessa){x={kind,vz:v.roundIdx+1,val:v.value,nv,p:M.conta(v).p,pw,lead:!v.rounds[v.roundIdx].plays[op],sc:v.score.slice(),no:v.handNo};
    if(kind==='turn'){let k=0;const N=60;for(let i=0;i<N;i++){const a=od(structuredClone(v),E.rngFrom(E.sha256('q'+i)),structuredClone(mem));if(a.type==='raise')k++}x.q=k/N}}}}}
 const a=od(v,rng,mem);if(x){x.fez=a.type;D.push(x)}return a};
 let g;try{g=Mesa.montar(s).g}catch(e){M.decide=od;continue}M.decide=od;
 for(const x of D){const h=g.record.hands.find(h=>h.no===x.no);if(!h||h.winner==null)continue;const[b,a]=h.scoreBefore,w=h.winner===1;const base=wq(a,b);x.d=(w?wq(a+h.points,b):wq(a,b+h.points))-base;x.corre=wq(a,b+x.val)-base;x.pts=(w?1:-1)*h.points;x.mv=s.mv||1;x.ts=s.criada;x.id=s.id;o.push(x)}}
fs.writeFileSync(sai,JSON.stringify(o));

const fs=require('fs'),R=process.cwd()+'/plataforma/';require(R+'mestre-tabela.js');
const M=require(R+'mestre.js'),V=require(R+'mestre2.js'),Mesa=require(R+'mesa.js');
const all=JSON.parse(fs.readFileSync(process.argv[2])).filter(s=>s.mv===20&&!/^teste/i.test(s.apelido||''));
const orig=M.decide;let D;const out=[],ms=[];
M.decide=(v,r,m)=>{const st0={...V.st};const a=orig(v,r,m);const src=V.st.tabela>st0.tabela?'T20':V.st.antigo>st0.antigo?'v19':V.st.certeza>st0.certeza?'cert':'v19*';
 const pol=src=='T20'?V.politica(v,.25,m):null;const raw=src=='T20'?V.politica(v,0,m):null;let p=null;try{p=M.conta(v).p}catch(e){}
 D.push({no:v.handNo,phase:v.phase,a,src,p,q:pol&&pol.q.map(x=>+x.toFixed(2)),raw:raw&&raw.q.map(x=>+x.toFixed(2)),hand:v.hand.map(c=>c.id),score:[...v.score],value:v.value,pend:v.pending&&v.pending.level,ri:v.roundIdx,res:[...v.results],last:v.lastRaiser,R:m&&m.R,A:m&&m.A,opT:v.rounds[v.roundIdx]&&v.rounds[v.roundIdx].plays[0]&&(v.rounds[v.roundIdx].plays[0].cov?'cob':v.rounds[v.roundIdx].plays[0].c.id),meT:v.rounds[v.roundIdx]&&v.rounds[v.roundIdx].plays[1]&&(v.rounds[v.roundIdx].plays[1].cov?'cob':v.rounds[v.roundIdx].plays[1].c.id)});return a};
all.forEach((s,i)=>{D=[];const m=Mesa.montar(s),g=m.g;let di=0;const L=[];
 L.push(`\n##### ${i+1}. ${s.id} ${s.apelido} | ${g.over?(g.matchWinner==1?'MESTRE GANHOU':'mestre perdeu'):'aberta'} ${g.score[1]}x${g.score[0]}`);
 let sc=[0,0];
 for(const h of g.record.hands){L.push(`M${h.no} [M ${sc[1]}x${sc[0]} A] vira ${h.vira} ${h.kind!='normal'?h.kind:''} mestre: ${s.maos[h.no-1].cartas.join(' ')}`);
  for(const e of h.events){let t='   ';if(e.p===1&&['play','raise','accept','run','fold','go'].includes(e.t)){const d=D.filter(d=>d.no==h.no&&d.phase!='reveal')[h._k=(h._k===undefined?0:h._k+1)];
    t+='MESTRE '+(e.t=='play'?(e.cov?'cob ':'')+e.c:e.t+(e.level||''));if(d)t+=`   {p=${d.p==null?'?':(100*d.p).toFixed(0)}% ${d.src} ${d.q?JSON.stringify(d.raw):''}}`}
   else if(e.p===0)t+='adv '+(e.t=='play'?(e.cov?'cob ':'')+e.c:e.t+(e.level||''));
   else if(e.t=='round')t+='-- vaza: '+(e.w==='t'?'empate':e.w==1?'mestre':'adv');else continue;L.push(t);}
  L.push(`   => ${h.winner==null?'empate':h.winner==1?'mestre':'adv'} +${h.points} (${h.how})`);if(h.winner!=null)sc[h.winner]+=h.points;}
 out.push(L.join('\n'));ms.push({id:s.id,apelido:s.apelido,win:g.over?g.matchWinner:null,score:g.score,hands:g.record.hands.map(h=>({...h,_k:undefined})),D,maos:s.maos});
});
fs.writeFileSync(process.argv[3]+'.txt',out.join('\n'));fs.writeFileSync(process.argv[3]+'.json',JSON.stringify(ms));
ms.forEach((m,i)=>console.log(i+1,m.apelido,m.win==1?'G':'P',m.score[1]+'x'+m.score[0],m.hands.length,'mãos'));

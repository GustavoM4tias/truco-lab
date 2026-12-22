// mesma carta, mesma situacao: v12 x 21.x x 21.3. Desconta sorte da carta por regressao.
const fs=require('fs'),P=process.cwd()+'/plataforma/';require(P+'mestre-tabela.js');const Mesa=require(P+'mesa.js'),M=require(P+'mestre.js'),E=require(P+'engine.js'),C=JSON.parse(fs.readFileSync('dados/v2/chance-partida-meio.json')),W=(a,b)=>a>=12?1:b>=12?0:C[a][b];
const H=[],D=[];
for(const s of JSON.parse(fs.readFileSync('dados/mesas-2026-12-22-v213b.json'))){if(/teste/i.test(s.apelido||''))continue;const v=s.mv||1;if(v<11)continue;let g;try{g=Mesa.montar(s).g}catch(e){continue}
for(const h of g.record.hands){if(!h.how&&h.winner==null)continue;if(h.kind!=='normal'||!h.start[1]||h.start[1].length<3)continue;const mr=(E.cardFromId(h.vira).r+1)%10,st=c=>c?M.s14(E.cardFromId(c),mr):-1,[b,a]=h.scoreBefore,d=(h.winner===1?W(a+h.points,b):W(a,b+h.points))-W(a,b);
const m=h.start[1].map(st).sort((x,y)=>y-x),e=h.events.filter(x=>['play','raise','accept','run'].includes(x.t)),pl=e.find(x=>x.t==='play'),lead=pl?pl.p:(e[0]?e[0].p:0);
H.push({v,s:s.id,m,lead,d,esc:Math.min(W(a+1,b)-W(a,b),1)});
// pontos de decisao de pedir (nivel 1) e de responder ao 3
let nivel=1,R=[[],[]],vz=[],mao=m.slice(),left=h.start[1].map(st);
let cur=[];const res=[];
for(let i=0;i<e.length;i++){const x=e[i];const vaza=res.length+1;
 const sit=res.map(z=>z===1?'G':z===0?'P':'E').join('')+(cur.length&&cur[0].p===0?(cur[0].k>Math.max(...left)?'|perdendo':cur[0].k===Math.max(...left)?'|empata':'|cobre'):cur.length?'|jogou':'|sai');
 if(nivel===1&&x.p===1&&(x.t==='play'||x.t==='raise'))D.push({v,tipo:'pede',vaza,sit,mx:Math.max(...left),fez:x.t==='raise',cor:x.t==='raise'&&e[i+1]&&e[i+1].t==='run',d});
 if(x.t==='raise'&&x.p===0&&x.level===3&&e[i+1])D.push({v,tipo:'resp',vaza,sit,mx:Math.max(-1,...left),fez:e[i+1].t!=='run',d});
 if(x.t==='raise')nivel=x.level;
 if(x.t==='play'){const k=st(x.c);cur.push({p:x.p,k});if(x.p===1){const j=left.indexOf(k);if(j>=0)left.splice(j,1)}if(cur.length===2){const A=cur.find(z=>z.p===1),B=cur.find(z=>z.p===0);res.push(!A||!B?2:A.k>B.k?1:A.k<B.k?0:2);cur=[]}}
}}}
const grp=v=>v===12?'v12':v===21.3?'21.3':v>=21?'21-21.2':v===13?'v13':v>=20?'20.x':0;
// regressao com faixas
const feat=h=>[1,h.lead?1:0,...h.m.map(x=>x/13),...h.m.map(x=>x>=10?1:0),h.m[0]*h.m[1]/169,h.m[1]*h.m[2]/169,...[7,8,9,11,12,13].map(t=>h.m[0]>=t?1:0)].map(z=>z*h.esc);
const n=feat(H[0]).length,A=Array.from({length:n},()=>new Float64Array(n+1));for(const h of H){const f=feat(h);for(let i=0;i<n;i++){for(let j=0;j<n;j++)A[i][j]+=f[i]*f[j];A[i][n]+=f[i]*h.d}}for(let i=0;i<n;i++)A[i][i]+=.05;
for(let i=0;i<n;i++){const p=A[i][i];for(let j=i;j<=n;j++)A[i][j]/=p;for(let k=0;k<n;k++)if(k!==i){const q=A[k][i];for(let j=i;j<=n;j++)A[k][j]-=q*A[i][j]}}
const w=A.map(r=>r[n]),T={};for(const h of H){const k=grp(h.v);if(!k)continue;const f=feat(h),p=f.reduce((s,x,i)=>s+x*w[i],0),z=T[k]=T[k]||{n:0,p:0,r:0,q:0};z.n++;z.p+=p;z.r+=h.d-p;z.q+=(h.d-p)**2}
console.log('CHANCE DE PARTIDA por mao normal (x100): sorte da carta | jogo descontada a sorte');for(const k in T){const z=T[k];console.log(k.padEnd(9),z.n,'sorte',(100*z.p/z.n).toFixed(2),'| jogo',(100*z.r/z.n).toFixed(2),'±',(196*Math.sqrt(z.q/z.n/z.n)).toFixed(2))}
const fx=m=>m>=10?'manilha':m>=7?'A-3':m>=4?'Q-K':'fraca';
for(const tipo of ['pede','resp']){console.log('\n'+(tipo==='pede'?'PEDE TRUCO: % das vezes que pediu (correm%, media)':'ADV PEDE 3: % que aceitou (media quando aceita)'));const Q={};for(const x of D){if(x.tipo!==tipo)continue;const g=grp(x.v);if(!['v12','21-21.2','21.3'].includes(g))continue;const k='v'+x.vaza+' '+x.sit+' '+fx(x.mx),z=((Q[k]=Q[k]||{})[g]=Q[k][g]||[0,0,0,0]);z[0]++;if(x.fez){z[1]++;z[2]+=x.d;z[3]+=x.cor?1:0}}
for(const k of Object.keys(Q).sort()){const t=(Q[k]['21.3']||[0])[0]+(Q[k]['21-21.2']||[0])[0];if(t<15)continue;console.log(k.padEnd(28),['v12','21-21.2','21.3'].map(g=>{const z=Q[k][g];return (z?`${g} ${z[1]}/${z[0]}=${(100*z[1]/z[0]).toFixed(0)}%`+(z[1]?` ${tipo==='pede'?'corr'+(100*z[3]/z[1]).toFixed(0)+' ':''}${(100*z[2]/z[1]).toFixed(1)}`:''):'').padEnd(34)}).join('|'))}}

/* Uso: node ml/julgar-correcao.js <prefixo das 6 saidas de colher-decisoes.js, partes 0 a 5> */
const fs=require('fs');let A=[];for(let i=0;i<6;i++)A=A.concat(JSON.parse(fs.readFileSync(process.argv[2]+i+'.json')));
const t12=[...new Set(A.filter(x=>x.mv===12).sort((a,b)=>a.ts<b.ts?-1:1).map(x=>x.id))],met=new Set(t12.slice(0,t12.length>>1));
const G={'v12 1a metade':x=>x.mv===12&&met.has(x.id),'v12 2a metade':x=>x.mv===12&&!met.has(x.id),'outras':x=>x.mv!==12,'CONFERENCIA (2a+outras)':x=>!met.has(x.id),'total':x=>true};
const ic=l=>{const n=l.length;if(!n)return'-';const m=l.reduce((a,b)=>a+b,0)/n,s=Math.sqrt(l.reduce((a,b)=>a+(b-m)**2,0)/n/Math.max(1,n-1));return`${(100*m).toFixed(1)} ±${(196*s).toFixed(1)}`};
const paga=(nome,f)=>{console.log('\n'+nome+'  [ganho de PAGAR em vez de correr, em chance de partida]');for(const k in G){const B=A.filter(x=>x.kind==='resp'&&f(x)&&G[k](x)),P=B.filter(x=>x.fez!=='run');console.log('  '+k.padEnd(24),'casos',B.length,'pagou',P.length,'ganhou',P.filter(x=>x.pts>0).length,'|',ic(P.map(x=>x.d-x.corre)))}};
paga('1. truco (3) com a minha carta decidindo na mesa, regra pk (65%+)',x=>x.nv===3&&x.pw!==null&&x.pw>=.65);
paga('1b. idem, 65-80%',x=>x.nv===3&&x.pw!==null&&x.pw>=.65&&x.pw<.8);paga('1c. idem, 80%+',x=>x.nv===3&&x.pw!==null&&x.pw>=.8);
paga('2. aumento para 6+ com conta 80%+',x=>x.nv>=6&&x.p>=.8);
const pede=(nome,f)=>{console.log('\n'+nome+'  [ganho de PEDIR em vez de jogar; sorteio da tabela como teste natural]');for(const k in G){const B=A.filter(x=>x.kind==='turn'&&f(x)&&G[k](x)&&x.q>0&&x.q<1),R=B.filter(x=>x.fez==='raise'),N=B.filter(x=>x.fez!=='raise');
 const c=x=>Math.min(.97,Math.max(.03,x.q));const wm=(l,w)=>{const s=l.reduce((a,x)=>a+w(x),0);const m=l.reduce((a,x)=>a+w(x)*x.d,0)/s;return[m,l.reduce((a,x)=>a+(w(x)*(x.d-m))**2,0)/s/s]};
 // pesos para comparar situacoes iguais (sobreposicao): pediu pesa 1-q, nao pediu pesa q
 const a=wm(R,x=>1-c(x)),b=wm(N,x=>c(x));console.log('  '+k.padEnd(24),'pediu',R.length,'nao pediu',N.length,'|',R.length&&N.length?`${(100*(a[0]-b[0])).toFixed(1)} ±${(196*Math.sqrt(a[1]+b[1])).toFixed(1)}`:'-')}};
pede('3. truco na 3a vaza abrindo, conta abaixo de 50%',x=>x.val===1&&x.vz===3&&x.lead&&x.p<.5);
pede('3b. idem, abaixo de 35%',x=>x.val===1&&x.vz===3&&x.lead&&x.p<.35);
pede('4. aumentar para 6+ com conta abaixo de 50%',x=>x.val>=3&&x.p<.5);
pede('4b. aumentar para 6+ abaixo de 80%',x=>x.val>=3&&x.p<.8);
// aumento em resposta (truco dele -> 6) com mao fraca, contra correr
console.log('\n4c. respondeu ao pedido dele AUMENTANDO, conta < 50% [contra correr]');for(const k in G){const B=A.filter(x=>x.kind==='resp'&&x.fez==='raise'&&x.p<.5&&G[k](x));console.log('  '+k.padEnd(24),B.length,ic(B.map(x=>x.d-x.corre)))}

const fs=require('fs'),R=process.cwd()+'/plataforma/';require(R+'mestre-tabela.js');const M=require(R+'mestre.js'),wq=M.wq,W=(a,b)=>a>=12?1:b>=12?0:wq(a,b);
console.log('wq 7x10',W(7,10).toFixed(3),'10x9',W(10,9).toFixed(3),'precisa blefe',(W(7,10)/W(10,9)).toFixed(3),'| 7x9',W(7,9).toFixed(3),'5x9',W(5,9).toFixed(3),'5x10',W(5,10).toFixed(3),'6x9',W(6,9).toFixed(3),'8x9',W(8,9).toFixed(3));
const H=JSON.parse(fs.readFileSync('dados/v2/maos.json'));
// pedidos dele na última carta, minha à vista, e eu pagando/aumentando: quantas ganhei, por placar dele
const J=JSON.parse(fs.readFileSync(process.argv[2]));const RK='4567QJKA23',NN='♦♠♥♣';const T={};
const st=(c,v)=>RK.indexOf(c[0])===(RK.indexOf(v[0])+1)%10?10+NN.indexOf(c[1]):RK.indexOf(c[0]);
const run=(hs,tag)=>{for(const h of hs){if(h.kind!='normal')continue;let nr=0,P=[];for(let i=0;i<h.ev.length;i++){const e=h.ev[i];if(e.t=='round'){nr++;P=[]}if(e.t=='play')P.push(e);
 if(e.t=='raise'&&e.p===0&&nr==2&&P.length==1&&P[0].p==1&&P[0].c){const s=st(P[0].c,h.vira),c=s>=10?'manilha':s>=8?'2/3':s>=5?'JKA':'4-Q';const nx=h.ev[i+1];const k=tag+' '+c+' '+(h.sc[0]>=9?'adv 9+':'adv <9')+' nivel'+(e.level>=6?'6+':3);const t=T[k]=T[k]||[0,0,0];t[0]++;if(nx&&nx.t!='run'){t[1]++;if(h.w==1)t[2]++}break}}}};
run(H,'antigas');
J.forEach(m=>{let sc=[0,0];run(m.hands.map(h=>{const o={kind:h.kind,vira:h.vira,ev:h.events,sc:[...sc],w:h.winner};if(h.winner!=null)sc[h.winner]+=h.points;return o}),'v20')});
for(const k of Object.keys(T).sort())console.log(k.padEnd(34),'pedidos',T[k][0],'paguei',T[k][1],'ganhei',T[k][2]);
// blocos
const bl=(a,b)=>{let o={maos:0,blefe:0,bpago:0,bd:0,pag:0,pg:0,pd:0,ini:0,ni:0,forte:0,fper:0};J.slice(a,b).forEach(m=>{for(const h of m.hands){if(h.kind!='normal')continue;o.maos++;const ds=m.D.filter(d=>d.no==h.no&&d.phase!='reveal');const f=ds.find(d=>d.phase=='turn'||d.phase=='response');if(f&&f.p!=null&&f.hand.length==3){o.ini+=f.p;o.ni++;if(f.p>=.8){o.forte++;if(h.winner!==1)o.fper++}}
 const sc=ds.length?ds[0].score:[0,0],fim=h.winner==null?W(sc[1],sc[0]):h.winner==1?W(sc[1]+h.points,sc[0]):W(sc[1],sc[0]+h.points);
 for(const d of ds){if(d.a.type=='raise'&&d.p<.3){o.blefe++;const paid=h.how!='run'||h.winner!==1;if(paid)o.bpago++;o.bd+=fim-W(sc[1],sc[0]+d.value)}
 if(d.phase=='response'&&d.a.type!='run'&&d.pend==3){o.pag++;if(h.winner==1)o.pg++;o.pd+=fim-W(sc[1],sc[0]+d.value)}}}});o.ini=(o.ini/o.ni).toFixed(3);o.bd=o.bd.toFixed(2);o.pd=o.pd.toFixed(2);return o};
console.log('1-11 ',JSON.stringify(bl(0,11)));console.log('12-17',JSON.stringify(bl(11,17)));
console.log('\nblefes pagos e aceites perdidos');J.forEach((m,i)=>{for(const h of m.hands){const ds=m.D.filter(d=>d.no==h.no);for(const d of ds){if(d.a.type=='raise'&&d.p<.3&&(h.how!='run'||h.winner!==1)||d.phase=='response'&&d.a.type!='run'&&h.winner!==1)console.log(i+1,'M'+h.no,d.score[1]+'x'+d.score[0],d.phase,d.a.type,'p',(100*d.p).toFixed(0),d.src,'mesa',d.meT,'mao',d.hand.join(' '),'fim',h.winner,h.points,JSON.stringify(d.raw))}}});

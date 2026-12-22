// nas mesmas situações das 17 partidas, o que a 19 faria; e, em todas as mesas, blefes por placar do adversário
const fs=require('fs'),R=process.cwd()+'/plataforma/';require(R+'mestre-tabela.js');const M=require(R+'mestre.js'),E=require(R+'engine.js'),Mesa=require(R+'mesa.js'),W=(a,b)=>a>=12?1:b>=12?0:M.wq(a,b);
const all=JSON.parse(fs.readFileSync(process.argv[2])).filter(s=>!/teste/i.test(s.apelido||''));const orig=M.decide;let on=false,c={b20:0,b19:0,n:0,p20:0,p19:0,np:0},D;const rr=E.rngFrom(E.sha256('x'));
M.decide=(v,r,m)=>{const mm=on?JSON.parse(JSON.stringify(m)):null;const a=orig(v,r,m);if(v.kind!='normal'||v.phase=='reveal'||v.phase=='onze')return a;const p=M.conta(v).p;D.push({no:v.handNo,a:a.type,p,sc:[...v.score],val:v.value});
 if(on){const f=t=>{let k=0;M.TILT.v2=0;for(let i=0;i<30;i++)if(orig(v,rr,JSON.parse(JSON.stringify(mm))).type==t)k++;M.TILT.v2=1;return k/30};
 if(v.canRaise&&v.phase=='turn'&&p<.3){c.n++;if(a.type=='raise')c.b20++;c.b19+=f('raise')}
 if(v.phase=='response'&&p>=.3&&p<.6){c.np++;if(a.type!='run')c.p20++;c.p19+=1-f('run')}
 if(v.handNo==11&&v.phase=='response'&&v.score[1]==7&&v.score[0]==9)console.log('valete: 19 correria em',f('run'),'pagaria',f('accept'),'aumentaria',f('raise'))}return a};
const T={};for(const s of all){on=s.mv===20;const g=on?'v20':'antigas';if(s.mv>=15&&s.mv<=17)continue;D=[];let m;try{m=Mesa.montar(s)}catch(e){continue}
 for(const h of m.g.record.hands)for(const d of D.filter(d=>d.no==h.no&&d.a=='raise'&&d.p<.3&&d.val==1)){const paid=!(h.how=='run'&&h.winner==1),k=g+(d.sc[0]>=9?' adv 9+':' adv <9');const t=T[k]=T[k]||[0,0,0];t[0]++;if(paid)t[1]++;const x=h.points||0,f=h.winner==1?W(d.sc[1]+x,d.sc[0]):h.winner===0?W(d.sc[1],d.sc[0]+x):W(d.sc[1],d.sc[0]);t[2]+=f-W(d.sc[1],d.sc[0]+1)}}
console.log(c);for(const k in T)console.log(k,'blefes de truco',T[k][0],'pagos',T[k][1],(100*T[k][1]/T[k][0]).toFixed(0)+'%','ganho medio',(T[k][2]/T[k][0]).toFixed(3));
for(const a of [6,7,8])for(const b of [9,10])console.log('eu',a,'ele',b,'preciso que seja blefe em',(100*W(a,b+1)/W(a+3,b)).toFixed(0)+'%');

/* Uma linha por mão das mesas reais. Uso: node ml/maos-extrair.js <mesas.json> <saida.json> */
const R=require('path').join(__dirname,'..'),fs=require('fs');require(R+'/plataforma/mestre-tabela.js');const Mesa=require(R+'/plataforma/mesa.js'),M=require(R+'/plataforma/mestre.js'),E=require(R+'/plataforma/engine.js');
const a=JSON.parse(fs.readFileSync(process.argv[2])),out=[];let i=0;
for(const s of a){i++;if(!s.maos||!s.maos.length||/^teste/i.test(s.apelido||''))continue;let m;try{m=Mesa.montar(s)}catch(e){continue}
for(const h of m.g.record.hands){if(!h.how)continue;const st=h.start[1].map(E.cardFromId),v=E.cardFromId(h.vira);
const view={me:1,phase:'turn',vira:v,manilha:(v.r+1)%10,hand:st,oppCount:3,rounds:[{leader:h.mao,plays:[null,null]}],roundIdx:0,results:[]};
out.push({mv:s.mv||1,mesa:i,ap:s.apelido,no:h.no,mao:h.mao,kind:h.kind,sc:h.scoreBefore,vira:h.vira,m:h.start[1],o:h.start[0],ev:h.events.filter(e=>e.t!='deal'&&e.t!='hand'&&e.t!='match'&&e.t!='reveal'),w:h.winner,pts:h.points,how:h.how,value:h.value,p:+M.conta(view).p.toFixed(4),over:m.g.over,venc:m.g.over?m.g.matchWinner:null,B:h.no})}}
fs.writeFileSync(process.argv[3],JSON.stringify(out));console.log(out.length,'maos');console.log(JSON.stringify(out[500]));

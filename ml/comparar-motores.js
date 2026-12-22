/* Uso: node ml/comparar-motores.js <pasta do motor antigo> <pasta do novo> <mesas.json> <parte> <partes> */
// cada decisao real da v12: motor antigo e 12.1, mesma visao, mesma memoria, mesmo sorteio
const fs=require('fs'),[,,A,B,arq,pt,np]=process.argv;require(A+'/mestre-tabela.js');require(B+'/mestre-tabela.js');const Ma=require(A+'/mestre.js'),Mb=require(B+'/mestre.js'),Sa=require(A+'/mesa.js'),Sb=require(B+'/mesa.js'),E=require(B+'/engine.js');
const all=JSON.parse(fs.readFileSync(arq)).filter(s=>(s.mv||1)<=12).filter((_,i)=>i%np==pt);let ig=0,n=0,dec=0,dif=0;const D={},ex=[];
for(const s of all){const f=m=>{try{return JSON.stringify(m.foto(structuredClone(s)).foto)}catch(e){return'E'+e.message}};n++;if(f(Sa)===f(Sb))ig++;
 if(s.mv!==12)continue;const od=Ma.decide;Ma.decide=(v,rng,mem)=>{for(let k=0;k<4;k++){const sd=E.sha256(s.id+v.handNo+v.phase+v.roundIdx+k+dec),x=od(structuredClone(v),E.rngFrom(sd),structuredClone(mem)),y=Mb.decide(structuredClone(v),E.rngFrom(sd),structuredClone(mem));dec++;if(JSON.stringify(x)!==JSON.stringify(y)){dif++;const t=v.phase+' nivel '+(v.pending?v.pending.level:'-')+': '+x.type+'->'+y.type;D[t]=(D[t]||0)+1}}return od(v,rng,mem)};try{Sa.montar(s)}catch(e){}Ma.decide=od}
console.log(JSON.stringify({mesas:n,iguais:ig,decisoes:dec,diferentes:dif,quais:D}));

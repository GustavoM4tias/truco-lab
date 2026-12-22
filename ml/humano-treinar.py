"""Ensina a rede que joga como as pessoas das mesas reais (dados de ml/humano-extrair.js).
Cartas que a pessoa nao mostrou: cada mao possivel entra com o peso do quanto explica os lances (verossimilhanca marginal).
Uso: python ml/humano-treinar.py <pasta> <saida.json> [parte 0|1|t] [tipos] [ocultos] [l2]
parte: 0 ou 1 = aprende so com metade das mesas (a outra metade confere); t = todas."""
import sys,json,numpy as np,torch
torch.set_num_threads(1);torch.manual_seed(7)
P,OUT=sys.argv[1:3];parte=sys.argv[3] if len(sys.argv)>3 else 't';K=int(sys.argv[4]) if len(sys.argv)>4 else 3
HID=int(sys.argv[5]) if len(sys.argv)>5 else 32;L2=float(sys.argv[6]) if len(sys.argv)>6 else 1e-3
r=lambda n,t:np.fromfile(f'{P}/{n}',dtype=t)
A=torch.tensor(r('A.i32',np.int32)).long();N=len(A);X=torch.tensor(r('X.f32',np.float32).reshape(N,-1));X=X[:,:int(__import__('os').environ.get('MEDIDAS',X.shape[1]))];SEM=[int(z) for z in __import__('os').environ.get('SEM','').split(',') if z];X[:,SEM]=0;M=r('M.i32',np.int32)
M=torch.tensor(((M[:,None]>>np.arange(9))&1).astype(bool));G=torch.tensor(r('G.i32',np.int32)).long();S=torch.tensor(r('S.i32',np.int32)).long()
hm=r('H.i32',np.int32);um,hm=np.unique(hm,return_inverse=True);hm=torch.tensor(hm).long();nm=len(um);nh=len(hm);ns=len(S)
par=torch.tensor((um//4)%2)  # blocos de 4 mesas seguidas: a mesma pessoa costuma jogar em sequencia
tr=torch.ones(nm,dtype=torch.bool) if parte=='t' else par==int(parte)
D=X.shape[1]
pr=lambda *s,g=.1:torch.nn.Parameter(torch.randn(*s)*g)
W1=pr(HID,D);b1=pr(HID);W2=pr(9,HID);b2=pr(9,g=.01);Dk=pr(9,D,g=.01);T=pr(K,HID,g=.3);To=pr(K,9,g=.3);pi=torch.nn.Parameter(torch.zeros(K))
ps=[W1,b1,W2,b2,Dk,T,To,pi]
opt=torch.optim.Adam([{'params':[W1,W2,Dk,T,To],'weight_decay':0},{'params':[b1,b2,pi]}],lr=.01)
def lse(v,idx,n):
    m=torch.full((n,),-1e9).scatter_reduce(0,idx,v.detach(),'amax');return m+torch.log(torch.zeros(n).index_add(0,idx,torch.exp(v-m[idx]))+1e-30)
cnt=torch.zeros(nh).index_add(0,S,torch.ones(ns));SM=hm[S];
def ll(sel=None):
    x,m,a,g=(X,M,A,G) if sel is None else sel;base=x@W1.T+b1;out=[]
    for k in range(K):
        o=torch.tanh(base+T[k])@W2.T+b2+To[k]+x@Dk.T
        lp=torch.log_softmax(o.masked_fill(~m,-1e9),1).gather(1,a[:,None])[:,0]
        sq=torch.zeros(ns).index_add(0,g,lp);hl=lse(sq,S,nh)-torch.log(cnt)
        out.append(torch.zeros(nm).index_add(0,hm,hl))
    return torch.logsumexp(torch.stack(out,1)+torch.log_softmax(pi,0),1),torch.stack(out,1)
trs=tr[SM[G]];seltr=(X[trs],M[trs],A[trs],G[trs]);one=torch.zeros(nh).index_add(0,S,torch.zeros(ns))
f=torch.zeros(ns,dtype=torch.long).index_add(0,G,torch.ones(N,dtype=torch.long));first=torch.zeros(nh,dtype=torch.long).scatter(0,S,f)
dec=torch.zeros(nm).index_add(0,hm,first.float())
best=(1e9,None)
for it in range(int(sys.argv[7]) if len(sys.argv)>7 else 260):
    for gr in opt.param_groups: gr['lr']=.02*(1-it/(1.25*(int(sys.argv[7]) if len(sys.argv)>7 else 240)))
    if it>=int(__import__('os').environ.get('PARA','99999')): break
    opt.zero_grad();L,_=ll(seltr);loss=-(L[tr]).sum()/dec[tr].sum()+L2*sum((p**2).sum() for p in [W1,W2,Dk,T,To])*.1;loss.backward();opt.step()
    if it%20==19 and parte!='t':
        with torch.no_grad(): L,_=ll();e=-(L[~tr]).sum()/dec[~tr].sum();t=-(L[tr]).sum()/dec[tr].sum()
        print(it+1,'treino %.4f fora %.4f'%(t,e),flush=True)
        if e<best[0]: best=(e.item(),[p.detach().clone() for p in ps],it+1)
if parte!='t':
    for p,q in zip(ps,best[1]): p.data=q
    print('melhor',best[0],'em',best[2])
j=lambda p:[[round(float(z),4) for z in l] for l in p.detach()] if p.dim()==2 else [round(float(z),4) for z in p.detach()]
json.dump(dict(W1=j(W1),b1=j(b1),W2=j(W2),b2=j(b2),D=j(Dk),t=j(T),to=j(To),pi=j(torch.softmax(pi,0)),parte=parte),open(OUT,'w'));print('tipos',j(torch.softmax(pi,0)),'decisoes',int(dec.sum()),'mesas',nm)

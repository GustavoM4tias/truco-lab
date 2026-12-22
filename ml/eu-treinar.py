"""Rede pequena que imita o lance do proprio Mestre 3 (dados de ml/eu-gerar.js). Alvo: lances quase empatados dividem a chance.
Uso: python ml/eu-treinar.py <saida.json> <segundos> <pastas...>"""
import sys,json,glob,time,numpy as np,torch
torch.set_num_threads(3);torch.manual_seed(5);out,seg=sys.argv[1],float(sys.argv[2]);xs=[];vs=[]
for d in sys.argv[3:]:
    for f in sorted(glob.glob(d+'/X-*.f32')):
        v=np.fromfile(f.replace('X-','V-'),dtype=np.float32).reshape(-1,9);xs.append(np.fromfile(f,dtype=np.float32).reshape(len(v),-1));vs.append(v)
X=torch.tensor(np.concatenate(xs));V=torch.tensor(np.concatenate(vs));m=V>=0;U=V.clone();U[:,4]-=.02
Y=torch.softmax(torch.where(m,U/.012,torch.tensor(-1e9)),1);n=len(X);g=torch.randperm(n);te,tr=g[:n//12],g[n//12:];D=X.shape[1];Hn=40
pr=lambda *s,g=.1:torch.nn.Parameter(torch.randn(*s)*g)
W1,b1,W2,b2,Dk=pr(Hn,D,g=.2),pr(Hn),pr(9,Hn),pr(9,g=.01),pr(9,D,g=.01);ps=[W1,b1,W2,b2,Dk];opt=torch.optim.Adam(ps,lr=4e-3)
f=lambda x:torch.tanh(x@W1.T+b1)@W2.T+b2+x@Dk.T
def perda(i): return -(Y[i]*torch.where(m[i],torch.log_softmax(torch.where(m[i],f(X[i]),torch.tensor(-1e9)),1),torch.tensor(0.))).sum(1).mean()
t0=time.time();k=0
while time.time()-t0<seg:
    for gr in opt.param_groups: gr['lr']=4e-3*(1-(time.time()-t0)/seg)+1e-4
    i=tr[torch.randint(len(tr),(1024,))];opt.zero_grad();l=perda(i)+1e-5*sum((p**2).sum() for p in ps);l.backward();opt.step();k+=1
with torch.no_grad():
    q=torch.where(m[te],f(X[te]),torch.tensor(-1e9)).argmax(1);best=torch.where(m[te],U[te],torch.tensor(-9.)).max(1).values;got=U[te].gather(1,q[:,None])[:,0]
    print('decisoes',n,'passos',k,'perda treino %.3f fora %.3f'%(perda(tr[:20000]),perda(te)),'perde por lance (pontos de partida) %.2f'%(100*(best-got).mean()))
j=lambda p:[[round(float(z),4) for z in l] for l in p.detach()] if p.dim()==2 else [round(float(z),4) for z in p.detach()]
json.dump(dict(W1=j(W1),b1=j(b1),W2=j(W2),b2=j(b2),D=j(Dk)),open(out,'w'))

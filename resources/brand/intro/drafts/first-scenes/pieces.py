# Splits the final logo into named parts, and the lens shaped ones into cross sections along their own axis.
import re,json,numpy as np
d=json.load(open('final.json'))
def rings(s): return ['M'+r.strip() for r in s.split('M')[1:]]
def pts(r,n=14):
    tok=re.findall(r'[MLCZ]|-?\d+\.?\d*',r);i=0;c=None;o=[];cmd=None
    while i<len(tok):
        if tok[i] in'MLCZ':cmd=tok[i];i+=1
        if cmd=='Z':continue
        k={'M':1,'L':1,'C':3}[cmd];P=np.array(list(map(float,tok[i:i+2*k]))).reshape(-1,2);i+=2*k
        if cmd=='C':
            t=np.linspace(0,1,n+1)[1:,None];o+=list((1-t)**3*c+3*(1-t)**2*t*P[0]+3*(1-t)*t*t*P[1]+t**3*P[2])
        else:o.append(P[0])
        c=P[-1]
    return np.array(o)
al=rings(d['d']);sym=rings(d['sym']);rest=al[len(sym):]
names=['finL','brow','finR','p3','p4','iris']
out={'sym':{},'word':[],'sub':[],'bb':d['bb'],'sb':d['sb']}
def box(r):p=pts(r);return [*p.min(0),*p.max(0)]
for n,r in zip(names,sym):
    p=pts(r);print(n,[round(v) for v in box(r)])
    D=((p[:,None]-p[None])**2).sum(-1) if len(p)<2500 else None
    a,b=np.unravel_index(D.argmax(),D.shape);A,B=p[a],p[b]
    if A[0]>B[0]:A,B=B,A
    L=np.hypot(*(B-A));u=(B-A)/L;v=np.array([-u[1],u[0]]);q=np.c_[(p-A)@u,(p-A)@v];x0,x1=q[:,0].min(),q[:,0].max()
    e={'d':r,'box':box(r),'A':A.tolist(),'u':u.tolist(),'L':L}
    if n in('brow','p3','p4','iris'):
        xs=x0+(x1-x0)*(1-np.cos(np.linspace(0,np.pi,121)))/2;s=[]
        Q=np.r_[q,q[:1]]
        for x in xs:
            x=min(max(x,x0+1e-3),x1-1e-3);h=[]
            for (a0,b0),(a1,b1) in zip(Q[:-1],Q[1:]):
                if (a0<=x)!=(a1<=x):h.append(b0+(b1-b0)*(x-a0)/(a1-a0))
            s.append([round(float(x),2),round(float(min(h)),2),round(float(max(h)),2)])
            if len(h)!=2:print(' multi',n,x,len(h))
        e['sec']=s
    out['sym'][n]=e
L=sorted([(box(r),r) for r in rest],key=lambda z:z[0][0])
ym=max(b[3] for b,_ in L);top=[z for z in L if z[0][1]<60 and z[0][3]<200];
# the gap between both lines: STUDIOS starts where its S starts
ys=sorted(b[1] for b,_ in L);print([ [round(v) for v in b] for b,_ in L])
json.dump([b for b,_ in L],open('anim/boxes.json','w'))
def group(z):
    g=[]
    for b,r in z:
        for h in g:
            if b[0]<h['box'][2]-1 and b[2]>h['box'][0]+1 and min(b[2],h['box'][2])-max(b[0],h['box'][0])>.5*min(b[2]-b[0],h['box'][2]-h['box'][0]):
                h['d']+=r;h['box']=[min(h['box'][0],b[0]),min(h['box'][1],b[1]),max(h['box'][2],b[2]),max(h['box'][3],b[3])];break
        else:g.append({'d':r,'box':list(b)})
    return g
H=ym-max(ys)
S=[z for z in L if z[0][1]>50];W=[z for z in L if z[0][1]<=50]
out['word']=group(W);out['sub']=group(S);print(len(out['word']),len(out['sub']))
json.dump(out,open('anim/parts.json','w'),separators=(',',':'))

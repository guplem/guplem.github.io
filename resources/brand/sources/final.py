from fin import *
import sys,json
from multiprocessing import Pool
from shapely.geometry import Polygon
m.Polygon=Polygon
def soft64(g,r,c=None):
    c=r if c is None else c
    o=g.buffer(-r,quad_segs=64).buffer(r,quad_segs=64);return o.buffer(c,quad_segs=64).buffer(-c,quad_segs=64)
# --- least-squares Bezier fitting (Schneider), so the file holds true curves
def bz(P,t): t=t[:,None];return (1-t)**3*P[0]+3*(1-t)**2*t*P[1]+3*(1-t)*t*t*P[2]+t**3*P[3]
def fit1(d,t1,t2,u):
    b1=3*u*(1-u)**2;b2=3*u*u*(1-u);b0=(1-u)**3;b3=u**3
    A1=b1[:,None]*t1;A2=b2[:,None]*t2;C=np.array([[np.sum(A1*A1),np.sum(A1*A2)],[np.sum(A1*A2),np.sum(A2*A2)]])
    R=d-(b0+b1)[:,None]*d[0]-(b2+b3)[:,None]*d[-1];X=np.array([np.sum(A1*R),np.sum(A2*R)])
    L=np.hypot(*(d[-1]-d[0]))
    try:a=np.linalg.solve(C,X)
    except np.linalg.LinAlgError:a=np.array([L/3]*2)
    if min(a)<L*1e-3:a=np.array([L/3]*2)
    return np.array([d[0],d[0]+a[0]*t1,d[-1]+a[1]*t2,d[-1]])
def fitc(d,T,i,j,tol,out):
    q=d[i:j+1];t1=T[i];t2=-T[j]
    s=np.r_[0,np.cumsum(np.hypot(*np.diff(q,axis=0).T))];u=s/s[-1]
    for _ in range(5):
        P=fit1(q,t1,t2,u);e=np.hypot(*(bz(P,u)-q).T)
        if e.max()<tol or j-i<6: out.append(P);return
        d1=3*((1-u)**2)[:,None]*(P[1]-P[0])+6*((1-u)*u)[:,None]*(P[2]-P[1])+3*(u*u)[:,None]*(P[3]-P[2])
        d2=6*(1-u)[:,None]*(P[2]-2*P[1]+P[0])+6*u[:,None]*(P[3]-2*P[2]+P[1]);r=bz(P,u)-q
        den=np.sum(d1*d1,1)+np.sum(r*d2,1);u=np.clip(u-np.sum(r*d1,1)/np.where(abs(den)<1e-9,1,den),0,1)
    k=i+min(max(int(e.argmax()),3),j-i-3);fitc(d,T,i,k,tol,out);fitc(d,T,k,j,tol,out)
def curves(g,tol=.05):
    "straight runs become lines, everything between them becomes fitted curves"
    o='';cnt=0;dev=0
    for poly in getattr(g,'geoms',[g]):
        for ring in(poly.exterior,*poly.interiors):
            N=int(ring.length/.4);p=np.array([ring.interpolate(i/N,normalized=True).coords[0] for i in range(N)])
            K=10;v=np.roll(p,-K,0)-p;u=np.roll(p,-K//2,0)-p
            off=abs(v[:,0]*u[:,1]-v[:,1]*u[:,0])/np.hypot(*v.T)   # bow of a 4 unit chord
            st=off<4e-4;run=np.zeros(N,bool);i=0
            idx=np.flatnonzero(~st)
            if len(idx)==0: idx=np.array([0])
            segs=[]                                    # straight runs (start,end) as sample numbers
            for q,r_ in zip(idx,np.r_[idx[1:],idx[0]+N]):
                if r_-q-1+K>=30: segs.append((q+1,r_-1+K))
            T=np.roll(p,-3,0)-np.roll(p,3,0);T/=np.hypot(*T.T)[:,None]
            at=lambda k:p[k%N]
            out=[]
            if not segs: segs=[(int(np.argmin(off)),)*2]
            o+=f'M{at(segs[0][0])[0]:.2f} {at(segs[0][0])[1]:.2f}'
            for k,(s0,e0) in enumerate(segs):
                if e0>s0:o+=f'L{at(e0)[0]:.2f} {at(e0)[1]:.2f}';cnt+=1
                n0=segs[(k+1)%len(segs)];ns=n0[0]+(N if k==len(segs)-1 else 0);ids=np.arange(e0,ns+1)%N
                if len(ids)<4: o+=f'L{at(ns)[0]:.2f} {at(ns)[1]:.2f}';continue
                d=p[ids];TT=T[ids].copy()
                if e0>s0: w=at(e0)-at(s0);TT[0]=w/np.hypot(*w)
                if n0[1]>n0[0]: w=at(n0[1])-at(n0[0]);TT[-1]=w/np.hypot(*w)
                out=[];fitc(d,TT,0,len(d)-1,tol,out);cnt+=len(out)
                for P in out:
                    o+='C'+' '.join(f'{v:.2f}' for v in P[1:].ravel())
                    dev=max(dev,max(ring.distance(m.Point(*q)) for q in bz(P,np.linspace(0,1,9))))
            o+='Z'
    return o,cnt,dev
def level(g,h0,top=None):
    "squeeze the round end so that it lands on the line, with no cut"
    from shapely.ops import transform
    if top is None: ov=g.bounds[3];f=lambda x,y:(x,np.where(np.asarray(y)>-h0,-h0+(np.asarray(y)+h0)*h0/(h0+ov),y))
    else: c=top+h0;ov=top-g.bounds[1];f=lambda x,y:(x,np.where(np.asarray(y)<c,c+(np.asarray(y)-c)*h0/(h0+ov),y))
    return transform(f,g)
def word(z,track):
    "Triunity with flat joints, letters on the line, and a more open tail on the y"
    f,_,hf=load('righteous');b=hb.Buffer();b.add_str('Triunity');b.guess_segment_properties();hb.shape(hf,b,{'kern':True,'liga':False})
    sc=z/f['head'].unitsPerEm;x=0;out=[];xt=text('righteous','r',z).bounds[1]
    w=m.big(text('righteous','i',z));w=w.bounds[2]-w.bounds[0]
    for ch,p in zip('Triunity',b.glyph_positions):
        g0=text('righteous',ch,z,clean=True);
        raw_=load('righteous')[1][f.getBestCmap()[ord(ch)]]
        from fontTools.pens.boundsPen import BoundsPen
        bp=BoundsPen(load('righteous')[1]);raw_.draw(bp);lsb=bp.bounds[0]*sc
        if ch=='u': g0=level(g0,.3*z)
        if ch=='n': g0=level(g0,.3*z,xt)
        if ch=='y':
            u0=text('righteous','u',z);W=u0.bounds[2];xs=W-w/2;R=W/2-w/2;bot=u0.bounds[3]+AP+w/2
            a=[(xs,-z*.1),(xs,bot-R)]+[(xs-R+R*np.cos(t),bot-R+R*np.sin(t)) for t in np.linspace(0,np.pi/2,80)]+[(W*.27,bot)]
            g0=u0.intersection(m.box(-9,-9999,W,9)).union(LineString(a).buffer(w/2,cap_style=2,quad_segs=64))
            g0=g0.buffer(9,quad_segs=64).buffer(-9,quad_segs=64)
        out.append(m.T_(g0,x+lsb,0));x+=p.x_advance*sc+track
    g=m.U(out);return m.T_(g,-g.bounds[0],0)
AP=40
SYM=[soft64(g,12) for g in SHARP]
def tips(g,reach=62,name=''):
    "redraw each rounded tip: edge, one plain curve, then the circle, all tangent"
    R=g.exterior if g.exterior.is_ccw else type(g.exterior)(list(g.exterior.coords)[::-1])
    L=R.length;N=int(L/.5);h=L/N;p=np.array([R.interpolate(i*h).coords[0] for i in range(N)])
    v=np.roll(p,-4,0)-np.roll(p,4,0);a=np.arctan2(v[:,1],v[:,0]);w=24
    turn=(np.roll(a,-w)-np.roll(a,w)+np.pi)%(2*np.pi)-np.pi         # turn over 24 units
    hot=turn>1.0;ks=[]
    for i in np.flatnonzero(hot&~np.roll(hot,1)):
        j=i
        while hot[j%N]:j+=1
        ks.append((i+j)//2)
    keep=np.ones(N,bool);ins={}
    for k in ks:
        q=p[np.arange(k-10,k+11)%N];M=np.c_[2*q,np.ones(len(q))];c=np.linalg.lstsq(M,(q**2).sum(1),rcond=None)[0];C=c[:2];r=np.sqrt(c[2]+C@C)
        n=int(reach/h);ap=p[k%N];ax=ap-C;ax/=np.hypot(*ax);E=[]
        for sg in(-1,1):
            i=(k+sg*n)%N;P=p[i];t=p[(i-sg*6)%N]-p[(i+sg*6)%N];t/=np.hypot(*t)
            side=np.array([-ax[1],ax[0]]);side*=np.sign(side@(P-ap))
            h1=P+t*((ap-P)@ax-.50*r)/(t@ax);h2=ap+side*.60*r
            E.append(bz(np.array([P,h1,h2,ap]),np.linspace(0,1,120)))
        ins[(k-n)%N]=np.r_[E[0][:-1],E[1][::-1]];keep[np.arange(k-n,k+n+1)%N]=False
    out=[]
    for i in range(N):
        if i in ins:out+=list(ins[i])
        elif keep[i]:out.append(p[i])
    o=m.Polygon(out);print('tips',len(ks),'valid',o.is_valid,'max change %.1f'%o.hausdorff_distance(g));return o
def almond(up,dn,half,p=2.1):
    return soft64(m.rot(cres((-half,57+26*half/283),(half,57-26*half/283),up,-dn,p)),12)
def even(size=1.0,g0=None):
    "move (and turn a little) the almond until its three neighbours are equally far"
    fl,br,fr=[g.simplify(.3) for g in SYM[:3]];g0=m.A.scale(SYM[5],size,size) if g0 is None else g0;gs=g0.simplify(.3)
    place=lambda g,q:m.A.translate(m.A.rotate(g,q[2]),q[0],q[1])
    def sc(q):
        d=[place(gs,q).distance(o) for o in(fl,br,fr)];return min(d)-.25*(max(d)-min(d))-.15*abs(q[2])
    sc=lambda q:(lambda d:min(d)-.8*(max(d)-min(d))-.3*abs(q[2]))([place(gs,q).distance(o) for o in(fl,br,fr)])
    q=max(((x,y,t) for x in range(-4,27,3) for y in range(-18,10,3) for t in(-3,-1.5,0,1.5,3)),key=sc)
    q=np.array(max(((q[0]+x,q[1]+y,q[2]+t) for x in(-1.5,-.7,0,.7,1.5) for y in(-1.5,-.7,0,.7,1.5) for t in(-.7,0,.7)),key=sc))
    g=place(g0,q);print('almond',size,'move',q.round(1),'dist',[round(g.distance(o),1) for o in(fl,br,fr)]);return g
OLD=SYM[5]
def final(cap=300,ratio=.42,span=.72,drop=.40,gap=74,sym=1.08,cy=-42,bold=5,track=5):
    z=cap/-text('righteous','T',100).bounds[1]*100;r=12*sym
    a=word(z,track);a=m.U([soft64(q,r,r*.45) for q in a.geoms]);W=a.bounds[2]
    b=optical('STUDIOS',z*ratio,W*span).buffer(bold,join_style=2);b=m.U([soft64(q,r*.7,r*.3) for q in b.geoms])
    H=cap*ratio;tot=cap+cap*drop+H;y1=cy-tot/2+cap;y2=cy+tot/2
    S=scale(SYM,sym);x=max(g.bounds[2] for g in S)+gap;bb=b.bounds
    return S,m.T_(a,x,y1),m.T_(b,x+W/2-(bb[0]+bb[2])/2,y2)
if __name__=='__main__':
    print('before',[round(OLD.distance(o),1) for o in SYM[:3]])
    g=almond(78,40,278);SYM[5]=m.A.translate(m.A.rotate(g,-1.5),17.7,4.5)   # solved by even()
    SYM[:]=[tips(g,r) for g,r in zip(SYM,(34,34,34,34,34,34))];print('final dist',[round(SYM[5].distance(o),1) for o in SYM[:3]])
    S,A,B=final();x0,y0,x1,y1=m.U(S+[A,B]).bounds
    ds=Pool(4).map(curves,S+[A,B]);d=''.join(q[0] for q in ds);print('segments',sum(q[1] for q in ds),'kB',len(d)/1e3,'max dev',max(q[2] for q in ds),'centre A/B',(A.bounds[0]+A.bounds[2])/2,(B.bounds[0]+B.bounds[2])/2)
    sx=[g.bounds for g in S];sb=(min(q[0] for q in sx),min(q[1] for q in sx),max(q[2] for q in sx),max(q[3] for q in sx))
    json.dump({'d':d,'sym':''.join(q[0] for q in ds[:6]),'bb':[x0,y0,x1,y1],'sb':sb},open('final.json','w'))
    xm=A.bounds[0]-20
    open('z.html','w').write('<body style="margin:0;background:#fff">'+''.join(f'<svg width=1800 style="display:block" viewBox="{a:.0f} {y0-10:.0f} {w:.0f} {y1-y0+20:.0f}"><path fill="#141422" fill-rule="evenodd" d="{d}"/></svg>' for a,w in((x0-10,xm-x0+10),(xm,x1-xm+10))))

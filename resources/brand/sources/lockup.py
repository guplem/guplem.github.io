s=open('iris.py').read();exec(s[:s.index("if __name__")])
import uharfbuzz as hb
from fontTools.ttLib import TTFont
from fontTools.pens.recordingPen import DecomposingRecordingPen
_c={}
def load(k):
    if k not in _c:
        f=TTFont(f'ttf/{k}.ttf');_c[k]=(f,f.getGlyphSet(),hb.Font(hb.Face(hb.Blob.from_file_path(f'ttf/{k}.ttf'))))
    return _c[k]
def text(k,t,size,track=0,skew=0,clean=False):
    "outline of a word, baseline at y=0, left edge at x=0"
    f,gs_,hf=load(k);b=hb.Buffer();b.add_str(t);b.guess_segment_properties();hb.shape(hf,b,{'kern':True,'liga':False})
    sc=size/f['head'].unitsPerEm;x=0;out=[]
    for i,p in zip(b.glyph_infos,b.glyph_positions):
        pen=DecomposingRecordingPen(gs_);gs_[f.getGlyphName(i.codepoint)].draw(pen);C=[];cur=[]
        for op,a in pen.value:
            if op=='moveTo':cur=[a[0]]
            elif op=='lineTo':cur.append(a[0])
            elif op=='qCurveTo':
                pts=list(a)
                if pts[-1] is None: pts=pts[:-1];st=((pts[-1][0]+pts[0][0])/2,(pts[-1][1]+pts[0][1])/2);cur=[st];pts.append(st)
                for j in range(len(pts)-1):
                    c1=pts[j];e=pts[j+1] if j==len(pts)-2 else ((pts[j][0]+pts[j+1][0])/2,(pts[j][1]+pts[j+1][1])/2);s0=cur[-1]
                    for u in np.linspace(0,1,49)[1:]: cur.append(tuple((1-u)**2*s0[d]+2*u*(1-u)*c1[d]+u*u*e[d] for d in(0,1)))
            elif op=='curveTo':
                s0=cur[-1]
                for u in np.linspace(0,1,73)[1:]: cur.append(tuple((1-u)**3*s0[d]+3*(1-u)**2*u*a[0][d]+3*(1-u)*u*u*a[1][d]+u**3*a[2][d] for d in(0,1)))
            elif op in('closePath','endPath'):
                if len(cur)>2:C.append(cur)
                cur=[]
        sa=lambda c:sum(c[j-1][0]*c[j][1]-c[j][0]*c[j-1][1] for j in range(len(c)))
        if C:
            sg=np.sign(sa(max(C,key=lambda c:abs(sa(c)))))
            o=m.U([m.Polygon(c).buffer(0) for c in C if np.sign(sa(c))==sg]);h=[m.Polygon(c).buffer(0) for c in C if np.sign(sa(c))!=sg]
            if h:o=o.difference(m.U(h))
            o=m.A.affine_transform(o,[sc,0,0,-sc,0,0]);ch=t[i.cluster]
            if clean and k=='righteous' and ch in 'udnr':   # flat joint where the bowl meets the stem
                pts=list(m.big(o).exterior.coords);x0,y0,x1,y1=o.bounds;bh=.075*size
                if ch in 'ud':
                    lx=max(pts,key=lambda q:q[1])[0];o=o.union(m.box(lx,y1-bh,x1,y1))
                if ch=='n':
                    tx=min(pts,key=lambda q:q[1])[0];o=o.union(m.box(x0,y0,tx,y0+bh))
                if ch=='r': o=o.union(o.intersection(m.box(-999,y0-9,9999,y0+bh)).convex_hull)
                if ch=='d':
                    q=min((q for q in pts if q[0]<x1-.19*size),key=lambda q:q[1]);o=o.union(m.box(q[0],q[1],x1-.02*size,q[1]+bh))
            out.append(m.T_(o,(x+p.x_offset)*sc,0))
        x+=p.x_advance+track/sc
    g=m.U(out)
    if skew:g=m.A.skew(g,xs=-skew,origin=(0,0))
    return m.T_(g,-g.bounds[0],0)
def rnd(g,r):
    "round every corner with radius r, as in the symbol; thin parts stay"
    if r<1:return g
    o=g.buffer(-r,quad_segs=24).buffer(r,quad_segs=24)
    return o.buffer(r*.45,quad_segs=16).buffer(-r*.45,quad_segs=16)
def smp(g,sharp):
    L=g.exterior;N=int(L.length);p=np.array([L.interpolate(i*L.length/N).coords[0] for i in range(N)])
    w=np.fft.fftfreq(N)*2*np.pi;gs=lambda v,z:np.fft.ifft(np.fft.fft(v)*np.exp(-(w*z)**2/2)).real
    lo,hi=[np.stack([gs(p[:,i],z) for i in(0,1)],1) for z in(.8 if sharp else 2.5,13)]
    t=(np.hypot(*(lo-hi).T)>1.1).astype(float);t=np.clip(gs(t,20)*2.6,0,1)[:,None]
    return m.Polygon(lo*t+hi*(1-t)).buffer(0)
def symbol(r):
    b=m.mk(r=r,**k)[:5]+[m.big(m.soft(I['almendra'][2],r))]
    return [smp(m.rot(g),r<4) for g in b]
ROUND,SHARP=symbol(12),symbol(1.6)
def pth(g):
    o=''
    for q in getattr(g,'geoms',[g]):
        for ring in(q.exterior,*q.interiors): o+='M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in ring.simplify(.06).coords[:-1])+'Z'
    return o
def write(name,parts,pad=10,cols=(('','#141422'),('-blanco','#fff'))):
    g=m.U([q for p in parts for q in getattr(p,'geoms',[p])]);x0,y0,x1,y1=g.bounds
    d=''.join(pth(p) for p in parts)
    for suf,c in cols: open(f'root/project/logos/r6-{name}{suf}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{x0-pad:.0f} {y0-pad:.0f} {x1-x0+2*pad:.0f} {y1-y0+2*pad:.0f}"><path fill="{c}" fill-rule="evenodd" d="{d}"/></svg>')
    return x1-x0,y1-y0
def scale(sym,f): return [m.A.scale(g,f,f,origin=(0,0)) for g in sym]
def side(name,font,sharp=0,skew=0,cap=245,gap=95,track=0,small=False):
    "symbol left, two lines right; text corners use the radius of the symbol"
    S=SHARP if sharp else ROUND;r=0 if sharp else 12
    h=-text(font,'T',100).bounds[1];z=cap/h*100
    a=text(font,'Triunity',z,track,skew,not sharp)
    if small: z2=z*.44;b=text(font,'STUDIOS',z2,0,skew);b=text(font,'STUDIOS',z2,(a.bounds[2]-b.bounds[2])/6.4*.93,skew);r2=r*.62
    else: b=text(font,'Studios',z,track,skew,not sharp);r2=r
    H=cap*.44 if small else cap;lead=(cap*.36 if small else cap*.48)
    tot=cap+lead+H;ymid=-48;y1=ymid-tot/2+cap;y2=ymid+tot/2
    x=541+gap-25
    return write(name,S+[m.T_(rnd(a,r),x,y1),m.T_(rnd(b,r2),x,y2)])
def line(name,font,sharp=0,skew=0,cap=300,gap=110):
    S=SHARP if sharp else ROUND;r=0 if sharp else 12;z=cap/-text(font,'T',100).bounds[1]*100
    return write(name,S+[m.T_(rnd(text(font,'Triunity Studios',z,0,skew,not sharp),r),541+gap,-48+cap/2)])
def stack(name,font,sharp=0,skew=0,cap=150):
    S=SHARP if sharp else ROUND;r=0 if sharp else 12;z=cap/-text(font,'T',100).bounds[1]*100
    t=rnd(text(font,'Triunity Studios',z,0,skew,not sharp),r);return write(name,S+[m.T_(t,-t.bounds[2]/2,302+85+cap)])
if __name__=='__main__':
    import sys
    R=[('afilado-righteous','righteous',1,0)]+[(f'red-{f}',f,0,0) for f in('righteous','exo','kanit','days','audiowide','saira','oxanium','montalt','viga','krona','lexend','changa','rubik','gugi','zen','russo')]+[('red-righteous-i','righteous',0,11),('afilado-righteous-i','righteous',1,11)]
    for n,f,sh,sk in R: side(n,f,sh,sk)
    open('p.html','w').write('<body style="margin:0;display:grid;grid-template-columns:repeat(4,420px);gap:14px;padding:14px;background:#dde;font:14px sans-serif">'+''.join(f'<div style="background:#fff;padding:12px">{n}<img width=390 src="root/project/logos/r6-{n}.svg"></div>' for n,*_ in R))

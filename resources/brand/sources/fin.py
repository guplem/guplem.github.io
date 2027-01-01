from lockup import *
from shapely.geometry import LineString
def optical(word,z,W,depth=.22):
    "set each pair of letters at the same mean distance, so the rhythm is even"
    L=[text('righteous',c,z) for c in word];H=-L[1].bounds[1];ys=np.linspace(-H*.96,-H*.04,40)
    def prof(g,side):
        e=g.bounds[2] if side else 0;o=[]
        for y in ys:
            i=g.intersection(LineString([(-50,y),(2000,y)]))
            d=H*depth if i.is_empty else ((e-i.bounds[2]) if side else i.bounds[0]);o.append(min(d,H*depth))
        return np.array(o)
    own=[(prof(a,1)+prof(b,0)).mean() for a,b in zip(L,L[1:])]
    G=(W-sum(g.bounds[2] for g in L)+sum(own))/len(own);x=0;out=[]
    for i,g in enumerate(L):
        out.append(m.T_(g,x,0))
        if i<len(own): x+=g.bounds[2]+G-own[i]
    return m.U(out)
def build(cap=300,ratio=.40,span=.74,drop=.36,gap=80,bold=0,cy=-48,sym=1.0,track=0,r2=.7,base=None,give=False):
    """symbol + Triunity + STUDIOS centred under it.
    ratio: height of STUDIOS / cap height; span: its width / width of Triunity; drop: baseline to top of STUDIOS / cap"""
    z=cap/-text('righteous','T',100).bounds[1]*100
    a=rnd(text('righteous','Triunity',z,track,0,True),12*sym);W=a.bounds[2]
    z2=z*ratio;b=optical('STUDIOS',z2,W*span)
    if bold:b=b.buffer(bold,join_style=2)
    b=rnd(b,12*sym*r2);bx0,_,bx1,_=b.bounds
    H=cap*ratio;tot=cap+cap*drop+H;y1=cy-tot/2+cap;y2=cy+tot/2
    S=scale(ROUND,sym);sx=max(g.bounds[2] for g in S);x=sx+gap
    A=m.T_(a,x,y1);B=m.T_(b,x+W/2-(bx0+bx1)/2,y2)
    return S,A,B
def sheet(V,out,w=760,cols=2,bg='#141422',fg='#fff'):
    h=f'<body style="margin:0;display:grid;grid-template-columns:repeat({cols},{w}px);gap:12px;padding:12px;background:#667;font:16px sans-serif;color:#aaa">'
    for n,kw in V.items():
        S,A,B=build(**kw);g=m.U(S+[A,B]);x0,y0,x1,y1=g.bounds;p=60
        clr=A.distance(B)
        h+=f'<div style="background:{bg}"><svg width={w} viewBox="{x0-p} {y0-p} {x1-x0+2*p} {y1-y0+2*p}"><path fill="{fg}" fill-rule="evenodd" d="{"".join(pth(q) for q in S+[A,B])}"/></svg>{n} {kw} dist {clr:.0f}</div>'
    open(out,'w').write(h)
if __name__=='__main__':
    base=dict(ratio=.44,bold=3,span=.72,cap=300,sym=1.08)
    V={'1':dict(base,gap=68),'2':dict(base,gap=68,track=7,span=.71,bold=4),'3':dict(base,gap=60,track=5,ratio=.42,bold=5,span=.72,drop=.39)}
    h='<body style="margin:0;background:#667;font:14px sans-serif">'
    for n,kw in V.items():
        S,A,B=build(**kw);x0,y0,x1,y1=m.U(S+[A,B]).bounds;d=''.join(pth(q) for q in S+[A,B]);vb=f'{x0:.0f} {y0:.0f} {x1-x0:.0f} {y1-y0:.0f}'
        sv=lambda w,f:f'<svg width={w} viewBox="{vb}"><path fill="{f}" fill-rule="evenodd" d="{d}"/></svg>'
        h+=f'<div style="display:flex;margin:10px;height:390px"><div style="background:#141422;color:#999;padding:40px;width:1000px;box-sizing:border-box">{sv(900,"#fff")}{n}</div><div style="background:#fff;padding:24px;width:520px;display:flex;flex-direction:column;gap:26px;box-sizing:border-box">{sv(440,"#141422")}{sv(220,"#141422")}{sv(120,"#141422")}{sv(80,"#141422")}</div></div>'
    open('s2.html','w').write(h)

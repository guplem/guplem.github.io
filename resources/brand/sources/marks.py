import json,math,numpy as np,potrace,os
from PIL import Image,ImageDraw
from shapely.geometry import Polygon,Point,box,LineString
from shapely import affinity as A
from shapely.ops import unary_union as U
raw=[Polygon(p).buffer(0) for p in json.load(open('pieces.json'))][1:]
p1,p2,p3,p4,p5,p6=raw   # left fin, brow, right fin, iris, band, dome
TILT=-26.9
OR,PU,TE,BL,PE='#DC5A00','#431C5D','#38726C','#BCCBDE','#F7DED1'
def arc(x0,x1,y,b,n=90,cx=None):
    "points from x0 to x1 at height y, bulging b (negative is up)"
    c=(x1-x0)/2;m=(x0+x1)/2;s=abs(b);r=(c*c+s*s)/(2*s);t=math.asin(min(1,c/r))
    if s>c:t=math.pi-t
    return [(m+r*math.sin(a),y+math.copysign(1,b)*(r*math.cos(a)-(r-s))) for a in np.linspace(-t,t,n)]
def lens(x0,x1,y,up,dn): return Polygon(arc(x0,x1,y,-up)+arc(x0,x1,y,dn)[::-1]).buffer(0)
def above(x0,x1,y,up): return Polygon(arc(x0,x1,y,-up)+[(x1,y),(1500,y+300),(1500,-2000),(-1500,-2000),(-1500,y+300),(x0,y)]).buffer(0)
def soft(g,r): return g.buffer(-r).buffer(2*r).buffer(-r)
def rot(g,a=TILT): return A.rotate(g,a,origin=(0,0))
def fit(g):
    S=2;x0,y0,x1,y1=g.bounds;x0-=4;y0-=4;k=2
    im=Image.new('L',(int((x1-x0+8)*S*k),int((y1-y0+8)*S*k)),0);d=ImageDraw.Draw(im)
    f=lambda c:[((x-x0)*S*k,(y-y0)*S*k) for x,y in c]
    for q in getattr(g,'geoms',[g]):
        d.polygon(f(q.exterior.coords),fill=255)
        for h in q.interiors:d.polygon(f(h.coords),fill=0)
    im=im.resize((im.width//k,im.height//k),Image.LANCZOS)
    o=''
    F=lambda p:f'{p.x/S+x0:.1f} {p.y/S+y0:.1f}'
    for c in potrace.Bitmap(np.array(im)<128).trace(turdsize=20,alphamax=1.0,opttolerance=.5):
        o+='M'+F(c.start_point)
        for s in c.segments: o+=('L'+F(s.c)+'L'+F(s.end_point)) if s.is_corner else ('C'+F(s.c1)+' '+F(s.c2)+' '+F(s.end_point))
        o+='Z'
    return o
def poly(pts): return 'M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in pts)+'Z'
def P(d,f,x=''): return f'<path fill="{f}" fill-rule="evenodd" d="{d}" {x}/>'
M={} # name -> fn(palette)->svg body ; palette = list of colours
def solid(name,gs,defc):
    ds=[(fit(rot(g)) ,i) for g,i in gs]
    M[name]=(lambda c:''.join(P(d,c[i%len(c)]) for d,i in ds),defc)
# 1 Evolución: same six pieces, even gaps, soft tips
g2=p2; q1=p1.difference(g2.buffer(24));q3=p3.difference(g2.buffer(24));q4=p4.difference(U([q1,q3]).buffer(26)).difference(g2.buffer(30))
solid('evolucion',[(soft(g,6),0) for g in (q1,g2,q3,q4,p5,p6)],['#141422'])
# 2 Esencial: three masses
sil=U([p5,p6]).buffer(60).buffer(-60)
cap=Point(15,-118).buffer(285,quad_segs=90).intersection(above(-640,640,0,182)) 
brow=lens(-600,600,0,135,1).difference(lens(-700,700,40,95,1))
low=lens(-600,600,0,60,290)
iris=lens(-270,270,75,95,80)
low=lens(-585,585,22,62,275).difference(iris)
solid('esencial',[(soft(cap,12),0),(soft(lens(-610,610,0,135,.5).difference(lens(-610,610,0,58,300)),5),1),(soft(low.difference(lens(-610,610,0,58,1).buffer(0).symmetric_difference(lens(-610,610,0,58,1))),10),2)],[OR,PU,PU])
# 3 Línea
def strokes(c,w=34):
    L=[arc(-235,265,-268,-135),arc(-425,455,-132,-150),arc(-600,600,0,-138)+arc(-600,600,0,285)[::-1]]
    o=f'<g transform="rotate({TILT})" fill="none" stroke="{c[0]}" stroke-width="{w}" stroke-linecap="round" stroke-linejoin="round">'
    def A_(x0,x1,y,b):
        c_=(x1-x0)/2;r=(c_*c_+b*b)/(2*abs(b));return f'M{x0} {y}A{r:.1f} {r:.1f} 0 0 {1 if b<0 else 0} {x1} {y}'
    o+=f'<path d="{A_(-235,265,-275,-120)}"/><path d="{A_(-420,450,-140,-135)}"/><path d="{A_(-600,600,0,-138)}{A_(-600,600,0,285)[len("M-600 0"):].join(["M-600 0",""])}"/>'
    o+=f'<circle cx="15" cy="62" r="105" stroke="{c[-1]}"/></g>'
    return o
M['linea']=(strokes,[TE,OR])
# 4 Planeta
C=Point(0,0).buffer(330,quad_segs=90)
ring=lens(-640,640,0,118,118); hole=lens(-430,430,-14,50,62)
top=C.difference(ring.buffer(34)).intersection(box(-900,-900,900,0)); bot=C.difference(ring.buffer(34)).intersection(box(-900,0,900,900))
cut=lens(-700,700,-112,125,.5).difference(lens(-700,700,-112,92,.5))
front=C.intersection(hole.buffer(-0))
solid('planeta',[(soft(top.difference(cut),5),0),(soft(bot,5),0),(soft(ring.difference(hole),5),1),(Point(0,2).buffer(36),0)],[PU,OR])
# 5 Capas
Ls=[fit(rot(g)) for g in (Point(15,-130).buffer(270,quad_segs=90),lens(-440,470,-60,190,150),lens(-600,600,0,138,285))]
M['capas']=(lambda c:'<g style="isolation:isolate">'+''.join(P(d,f,'style="mix-blend-mode:multiply"') for d,f in zip(Ls,c))+P(fit(rot(lens(-280,280,70,85,70))),c[3])+'</g>',['#FFB347','#FF8C7A','#9C7BE0','#FFFFFF'])
# 6 Trinidad
b1=A.translate(A.rotate(soft(lens(-500,500,0,190,.5).difference(lens(-500,500,0,55,1)),8),-9,origin=(0,0)),-34,-270)
b2=A.translate(A.rotate(soft(lens(-292,292,0,125,.5).difference(lens(-292,292,0,32,1)),5),-9,origin=(0,0)),-18,-150)
ds=[]
for k in range(3):
    ds.append((A.rotate(b1,120*k,origin=(0,0)),k)); ds.append((A.rotate(soft(b2,5),120*k,origin=(0,0)),k))
ir=soft(Point(0,0).buffer(72,quad_segs=60),1)
tri=[(fit(A.rotate(g,0,origin=(0,0))),i) for g,i in ds]
M['trinidad']=(lambda c:''.join(P(d,c[i%len(c)]) for d,i in tri)+P(fit(ir),c[-1]),[OR,PU,TE,'#141422'])
# 7 Píxel
art="""
.........aaaaaa.........
.......aaaaaaaaaa.......
......aaaaaaaaaaaa......
........................
....bbbbbbbbbbbbbbbb....
...bbbbbbbbbbbbbbbbbb...
........................
..cccccccccccccccccccc..
cccccccccccccccccccccccc
........................
ddddddd..........ddddddd
.dddddd..eeeeee..dddddd.
..ddddd..eeeeee..ddddd..
...ddddd........ddddd...
.....ddddd....ddddd.....
.......dddd..dddd.......
""".strip().split('\n')
def pix(c):
    s=46;o=''
    for y,r in enumerate(art):
        for x,ch in enumerate(r):
            if ch!='.': o+=f'<rect x="{(x-12)*s}" y="{(y-8)*s}" width="{s+.6}" height="{s+.6}" fill="{c["abcde".index(ch)%len(c)]}"/>'
    return f'<g shape-rendering="crispEdges">{o}</g>'
M['pixel']=(pix,['#FF8A3D','#FF8A3D','#F7DED1','#F7DED1','#6FE0CF'])
# 8 Horizonte
full=rot(U([Point(15,-130).buffer(285,quad_segs=90),lens(-610,610,0,138,285)]))
x0,y0,x1,y1=full.bounds;cu=[];y=y0+150;h=9
while y<y1: cu.append(box(-900,y,900,y+h)); y+=h+max(34,62-h*.45); h+=5.2
full=full.difference(rot(lens(-270,270,75,82,78)));hz=fit(soft(full.difference(U(cu)),4)); 
M['horizonte']=(lambda c:f'<defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="0" x2="0" y1="{y0:.0f}" y2="{y1:.0f}">'+''.join(f'<stop offset="{i/max(1,len(c)-1):.2f}" stop-color="{q}"/>' for i,q in enumerate(c if len(c)>1 else c*2))+'</linearGradient></defs>'+P(hz,'url(#g)'),['#FFC46B','#F0641E','#B12A6B','#5B2A86'])
# 9 Facetas
F=[([(-235,-262),(-70,-392),(20,-290)],0),([(-70,-392),(120,-392),(20,-290)],1),([(120,-392),(262,-262),(20,-290)],2),
([(-415,-100),(-310,-212),(20,-242),(20,-170)],0),([(20,-242),(340,-212),(445,-106),(20,-170)],2),
([(-600,0),(-200,-118),(20,-134),(20,-56)],0),([(20,-134),(240,-118),(600,0),(20,-56)],2),
([(-570,16),(-130,-24),(-325,64)],0),([(-570,16),(-325,64),(-14,268)],1),
([(582,18),(272,-16),(320,60)],1),([(582,18),(320,60),(4,284)],2),
([(-290,84),(60,-18),(285,30)],3),([(-290,84),(285,30),(40,96)],4)]
Fp=[(poly(rot(Polygon(q)).exterior.coords[:-1]),i) for q,i in F]
M['facetas']=(lambda c:''.join(f'<path d="{d}" fill="{c[i%len(c)]}" stroke="{c[i%len(c)]}" stroke-width="1.5"/>' for d,i in Fp),['#F58A42','#DC5A00','#A83F00','#56A79E','#38726C'])
O=[fit(rot(g)) for g in raw]
M['actual']=(lambda c:''.join(P(d,c[0]) for d in O),['#000000'])
VB='-620 -620 1240 1240'
def svg(n,c=None): f,d=M[n];return f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VB}">{f(c or d)}</svg>'
if __name__=='__main__':
    h='<body style="margin:0;display:grid;grid-template-columns:repeat(5,300px);font:16px sans-serif">'
    for n in M:
        bg='#1d1330' if n in('pixel','horizonte') else '#fff'
        h+=f'<div style="background:{bg};color:#888">{n}{svg(n)}</div>'.replace('url(#g)','url(#g)')
    open('sheet.html','w').write(h)

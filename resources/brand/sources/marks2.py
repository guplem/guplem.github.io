from marks import *
K='#141422'
def ell(x,y,rx,ry): return A.scale(Point(x,y).buffer(1,quad_segs=120),rx,ry)
# clean redraw with arcs only, same proportions as the original
brow=lens(-600,600,0,135,.5).difference(lens(-600,600,0,57,300))
def under(x0,x1,y,up): return box(-900,-900,900,900).difference(above(x0,x1,y,up))
band=ell(15,-62,447,215).intersection(under(-700,730,-25,218)).buffer(-110).buffer(110).intersection(above(-700,730,30,202))
dome=ell(15,-205,262,192).intersection(above(-600,630,-148,143))
shell=lens(-588,588,14,60,272).difference(brow.buffer(22)).difference(above(-600,600,0,40))
iris=A.rotate(lens(-272,272,46,58,60),-5,origin=(0,46))
def opening(x0,x1,y,up,dn):
    l=lens(x0,x1+70,y,up,dn);return U([l.intersection(box(-900,-900,0,900)),l.buffer(-82).buffer(82).intersection(box(-1,-900,900,900))])
openf=shell.difference(opening(-335,325,48,130,222)).difference(LineString([(-5,150),(5,330)]).buffer(13))
closed=shell.difference(opening(-330,330,42,130,160))
g2=p2;q1=p1.difference(g2.buffer(24));q3=p3.difference(g2.buffer(24));q4=p4.difference(U([q1,q3]).buffer(26)).difference(g2.buffer(30))
pol=[q1,g2,q3,q4,p5,p6]
clean=[brow,band,dome,openf,iris]
parts=lambda gs:[h for g in gs for h in getattr(g,'geoms',[g]) if h.area>300]
V={}
def add(n,gs,r=5,a=TILT,acc=None):
    gs=parts(gs); gs=[soft(g,r) for g in gs]
    gs=parts(gs); ds=[fit(rot(g,a)) for g in gs]; V[n]=ds
add('pulido',pol,6)
add('trazado',clean,4)
add('redondo',[g.buffer(-7) for g in parts(clean)],13)
add('aire',[g.buffer(-10) for g in parts(clean)],4)
add('denso',[dome.buffer(7),band.buffer(8),brow.buffer(5),openf.buffer(4),iris.buffer(3)],5)
# one band fewer: dome comes down to the brow
d2=ell(15,-130,345,232).intersection(above(-700,730,30,204))
add('cuatro',[d2,brow,openf,iris],5)
add('parpado',[brow,band,dome,closed,A.scale(iris,.88,1.12).buffer(0)],5)
add('abierto',[brow,band,dome,closed],6)
V['acento']=V['trazado']
add('actual',raw,0.01)
def body(n,c=K,acc=None):
    ds=V[n]
    return ''.join(P(d,acc if acc and i==len(ds)-1 else c) for i,d in enumerate(ds))
if __name__=='__main__':
    h='<body style="margin:0;display:grid;grid-template-columns:repeat(5,300px);font:16px sans-serif">'
    for n in V: h+=f'<div>{n}<svg viewBox="-620 -500 1240 950">{body(n,K,"#DC5A00" if n=="acento" else None)}</svg></div>'
    open('sheet.html','w').write(h)

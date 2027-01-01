import json
from marks import *
T_=A.translate
def clean_top(p,r):
    sw=U([T_(p,0,k*12) for k in range(40)]).buffer(.5).buffer(-.5)
    low=sw.difference(p.buffer(.3)); return sw.buffer(-r).buffer(r).difference(low).buffer(0)
p5c,p6c=clean_top(p5,170),clean_top(p6,150)
big=lambda g:max(getattr(g,'geoms',[g]),key=lambda h:h.area)
def mk(g1=30,g2=30,gf=30,gi=30,r=6,rf=None,band=p5,dome=p6,iris=p4,fl=p1,fr=p3,dy=0,thin=0,grow=0):
    brow=cut=p2
    if grow: brow,band,dome,iris,fl,fr=[x.buffer(grow) for x in(brow,band,dome,iris,fl,fr)]
    band=T_(band,0,37-g1-0*grow); dome=T_(dome,0,37-g1+49-g2)
    if grow: cut=brow
    if grow: band=T_(band,0,-2*grow);dome=T_(dome,0,-4*grow)
    if thin: brow,band=[x.buffer(-thin) for x in(brow,band)];dome=dome.buffer(-thin*.4)
    band=big(band.difference(brow.buffer(g1-1)));dome=big(dome.difference(band.buffer(g2-1)))
    fl,fr=[big(U([T_(x,0,dy)]+[T_(x,0,dy-k).intersection(box(-900,-900,900,dy-4)) for k in range(2,15,2)]).buffer(.3).difference(cut.buffer(gf))) for x in(fl,fr)]
    iris=big(T_(iris,0,dy).difference(U([fl,fr,brow]).buffer(gi)))
    rf=r if rf is None else rf
    return [big(soft(g,q)) for g,q in((fl,rf),(brow,r),(fr,rf),(band,r),(dome,r),(iris,r))]
fl8=A.rotate(p1,1.45,origin=(-570,16))
ic=T_(A.scale(p4,.9,.86),4,8)
DEF=[
('hueco','Mismo hueco','Todas las piezas a la misma distancia.',dict()),
('junto','Más junto','Huecos finos. El logo se lee como un bloque.',dict(g1=20,g2=20,gf=17,gi=19,r=5)),
('separado','Más separado','Huecos anchos. Cada pieza respira.',dict(g1=46,g2=46,gf=34,gi=26,dy=12,iris=T_(A.scale(p4,.92,.88),5,5))),
('ritmo','Huecos crecientes','Juntas abajo y cada vez más abiertas arriba.',dict(g1=32,g2=50,gf=17,gi=24)),
('afilado','Puntas afiladas','Hueco regular y todas las puntas bien finas.',dict(g1=28,g2=28,gf=24,gi=26,r=1.2)),
('suave','Puntas redondas','Hueco regular y puntas claramente redondas.',dict(g1=30,g2=30,gf=26,gi=28,r=12)),
('curvas','Curvas limpias','Sin el bache en los hombros de la franja central.',dict(band=p5c,dome=p6c)),
('base','Base alineada','Las dos puntas de abajo, largas y a la misma altura.',dict(fl=fl8,rf=2.2,gi=24,iris=T_(A.scale(p4,.95,.93),6,5))),
('iris','Iris centrado','Iris algo menor, con más aire alrededor.',dict(iris=ic,gi=34)),
('finas','Franjas finas','Franjas ligeras arriba y el peso abajo.',dict(g1=46,g2=50,gf=24,thin=8)),
('peso','Más peso','Todas las piezas un poco más gruesas.',dict(g1=22,g2=22,gf=19,gi=20,grow=6,rf=7,iris=T_(A.scale(p4,.95,.9),5,4))),
('suma','Todo junto','Mismo hueco, curvas limpias, base alineada e iris centrado.',dict(g1=28,g2=28,gf=26,gi=32,band=p5c,dome=p6c,fl=fl8,rf=2.5,r=5,iris=ic)),
]
V={n:[fit(rot(g)) for g in mk(**k)] for n,_,_,k in DEF}
V['actual']=[fit(rot(g)) for g in raw]
V['pulido']=json.load(open('pulido.json')) if 0 else None
g2_=p2;q1=p1.difference(g2_.buffer(24));q3=p3.difference(g2_.buffer(24));q4=p4.difference(U([q1,q3]).buffer(26)).difference(g2_.buffer(30))
V['pulido']=[fit(rot(big(soft(g,6)))) for g in(q1,g2_,q3,q4,p5,p6)]
VB2='-560 -425 1120 745'
svg3=lambda n,c='#141422',ov='':f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VB2}">'+''.join(P(d,c) for d in V[n])+ov+'</svg>'
LINE=''.join(f'<path d="{d}" fill="none" stroke="#DC5A00" stroke-width="5" stroke-linejoin="round"/>' for d in V['actual'])

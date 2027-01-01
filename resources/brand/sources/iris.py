s=open('build4.py').read()
exec(s[:s.index("for n,r in((")])
img=lambda f,st,alt='':f'<img src="logos/{f}.svg" alt="{alt}" style="display:block;{st}">'
card='background:#fff;border-radius:20px;'
lab=lambda t,d='':f'<div><h2 style="margin:0;font-size:22px;font-weight:700">{t}</h2>'+(f'<p style="margin:6px 0 0;font-size:17px;line-height:1.4;color:#4A4A5C">{d}</p>' if d else '')+'</div>'
name=lambda s,c='#141422':f'<div style="font-family:Saira,sans-serif;font-weight:600;font-size:{s}px;line-height:1.1;color:{c};white-space:nowrap">Triunity Studios</div>'
base=m.mk(r=12,**k)   # fl,brow,fr,band,dome,iris
fl,brow,fr=base[:3];env=m.U([fl,brow,fr])
def cres(L,R,up,dn,p=2.1):
    "edges bulge from the chord L-R: up and dn are heights, positive is up"
    L,R=np.array(L,float),np.array(R,float);d=R-L;c=np.hypot(*d);n=np.array([d[1],-d[0]])/c
    t=np.linspace(0,1,161);h=1-np.abs(2*t-1)**p
    e=lambda b:L+np.outer(t,d)+np.outer(h*b,n)
    return m.Polygon(list(map(tuple,e(up)))+list(map(tuple,e(dn)[::-1]))).buffer(0)
def grow_free(g,gap): return m.big(g.difference(env.buffer(gap)))
free=m.Polygon([(-420,-120),(420,-120),(420,160),(-420,160)]).difference(env.buffer(29))
I={
'almendra':('Almendra','Simétrica: las dos puntas iguales y la barriga en el centro.',cres((-282,86),(284,34),68,-40)),
'franja':('Como una franja','Se arquea igual que las franjas de arriba.',cres((-284,102),(308,44),95,21)),
'base':('Base recta','Arriba sigue el arco. Abajo queda casi recta.',cres((-277,96),(300,38),84,-8)),
'fina':('Más fina','La almendra, más estrecha y con más aire.',cres((-278,90),(284,38),52,-24)),
'corta':('Más corta','Arqueada y corta, con más aire a los lados.',cres((-245,92),(258,46),84,8)),
}
if __name__=='__main__':
    L='root/project/logos/r4-'
    for n,(t,d,g) in I.items():
        g=m.big(m.soft(g,12)); print(n,'gap fl/brow/fr',*(round(g.distance(x)) for x in(fl,brow,fr)),'area',round(g.area))
        m.V['r4'+n]=[sm(m.rot(x),6) for x in base[:5]+[g]]
        open(f'{L}{n}.svg','w').write(m.svg3('r4'+n)); open(f'{L}{n}-blanco.svg','w').write(m.svg3('r4'+n,'#fff'))
    print('actual',*(round(base[5].distance(x)) for x in(fl,brow,fr)))
    order=['almendra','franja','base','fina','corta']
    c=f'<div style="{card}padding:36px 40px 30px;display:flex;flex-direction:column;gap:26px">{img("r3-mix","width:100%","Mix anterior")}{lab("Antes","El mix B de la ronda 3, para comparar.")}</div>'
    for a,n in zip('12345',order):
        c+=f'<div style="{card}padding:36px 40px 30px;display:flex;flex-direction:column;gap:26px">{img("r4-"+n,"width:100%",I[n][0])}{lab(a+". "+I[n][0],I[n][1])}</div>'
    sz=''.join(f'<div style="display:flex;flex-direction:column;align-items:center;gap:12px">{img("r4-almendra",f"width:{w}px")}<div style="font-size:16px;color:#4A4A5C">{w} px</div></div>' for w in(96,48,32))
    body=f'''<div><h1 style="margin:0;font-size:64px;line-height:1.05;letter-spacing:-.03em;font-weight:700">La pieza central, más homogénea</h1><p style="margin:16px 0 0;font-size:22px;color:#4A4A5C">Solo cambia la pieza del centro. El resto es el mix B.</p></div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px">{c}</div>
<div style="display:grid;grid-template-columns:minmax(0,2fr) minmax(0,1fr);gap:24px">
<div style="{card}height:720px;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:34px;position:relative">{img("r4-almendra","width:720px","Propuesta 1, almendra")}{name(68)}<div style="position:absolute;left:32px;bottom:26px;font-size:18px;font-weight:600;color:#4A4A5C">1. Almendra</div></div>
<div style="display:flex;flex-direction:column;gap:24px"><div style="background:#141422;border-radius:20px;flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px">{img("r4-almendra-blanco","width:280px","La 1 en blanco")}{name(34,"#fff")}</div><div style="{card}flex:1;display:flex;align-items:flex-end;justify-content:center;gap:48px;padding-bottom:120px">{sz}</div></div>
</div>'''
    W,H=1900,2040
    open('root/project/Centro.dc.html','w').write(page('Ronda 4: pieza central',W,H,body))
    j=json.load(open('root/project/canvas.json'))
    j['boards']['Centro.dc.html']={'x':0,'y':0,'w':W,'h':H,'title':'Ronda 4: pieza central','page':'ronda4'}
    if 'Centro.dc.html' not in j['order']: j['order'].append('Centro.dc.html'); j['pages'].insert(0,{'id':'ronda4','name':'Ronda 4: pieza central'})
    j['launch']={'view':'canvas','page':'ronda4'}
    json.dump(j,open('root/project/canvas.json','w'),ensure_ascii=False)

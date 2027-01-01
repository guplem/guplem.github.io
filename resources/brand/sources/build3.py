import json,os,marks3 as m,importlib.util,sys
src=open('build2.py').read();a=src.index("def page(");z=src.index("img=lambda")
FONTS='family=Inter:wght@400;500;600;700&family=Saira:wght@600'
exec(src[a:z])
L='root/project/logos/r2-'
for n in m.V:
    open(f'{L}{n}.svg','w').write(m.svg3(n)); open(f'{L}{n}-blanco.svg','w').write(m.svg3(n,'#fff')); open(f'{L}{n}-sobre.svg','w').write(m.svg3(n,'#A9AEBD',m.LINE))
img=lambda f,st,alt='':f'<img src="logos/r2-{f}.svg" alt="{alt}" style="display:block;{st}">'
H1='margin:0;font-size:64px;line-height:1.05;letter-spacing:-.03em;font-weight:700'
c=o=''
for i,(n,t,d,_) in enumerate(m.DEF,1):
    c+=f'''<div style="background:#fff;border-radius:20px;padding:36px 32px 28px;display:flex;flex-direction:column;gap:26px">
{img(n,"width:100%",f"Propuesta {i}, {t}")}
<div style="display:flex;align-items:center;justify-content:center;gap:12px">{img(n,"width:58px")}<div style="font-family:Saira,sans-serif;font-weight:600;font-size:27px;white-space:nowrap">Triunity Studios</div></div>
<div><h2 style="margin:0 0 6px;font-size:22px;font-weight:700">{i}. {t}</h2><p style="margin:0;font-size:17px;line-height:1.4;color:#4A4A5C">{d}</p></div>
</div>
'''
    o+=f'''<div style="background:#fff;border-radius:20px;padding:28px 28px 24px;display:flex;flex-direction:column;gap:16px">{img(n+"-sobre","width:100%",f"{t} con el contorno del original")}<h2 style="margin:0;font-size:22px;font-weight:700">{i}. {t}</h2></div>
'''
ref=lambda n,t:f'<div style="display:flex;flex-direction:column;align-items:center;gap:10px">{img(n,"width:220px",t)}<div style="font-size:18px;font-weight:600;color:#4A4A5C">{t}</div></div>'
G='<div style="display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:24px">\n'
b1=f'''<div style="display:flex;justify-content:space-between;align-items:center"><h1 style="{H1}">Doce formas<br>de pulir el original</h1><div style="display:flex;gap:44px">{ref("actual","Original")}{ref("pulido","Pulido anterior")}</div></div>
{G}{c}</div>'''
b2=f'''<div><h1 style="{H1}">Qué cambia en cada una</h1><p style="margin:16px 0 0;font-size:22px;color:#4A4A5C">En gris, la propuesta. En naranja, el contorno del logo original.</p></div>
{G}{o}</div>'''
B={'Pulidos':('Ronda 2: pulidos',1900,1846,b1),'Cambios':('Ronda 2: qué cambia',1900,1360,b2)}
for k,(t,w,h,b) in B.items(): open(f'root/project/{k}.dc.html','w').write(page(t,w,h,b))
j=json.load(open('live.json')) if os.path.exists('live.json') else json.load(open('root/project/canvas.json'))
for k in j['boards']: 
    if k[:-8] not in B: j['boards'][k]['page']='ronda1'
x=0
for k,(t,w,h,b) in B.items(): j['boards'][k+'.dc.html']={'x':x,'y':0,'w':w,'h':h,'title':t,'page':'ronda2'}; x+=w+80
j['order']=[k for k in j['order'] if k[:-8] not in B]+[k+'.dc.html' for k in B]
j['pages']=[{'id':'ronda2','name':'Ronda 2: pulidos'},{'id':'ronda1','name':'Ronda 1'}]
j['launch']={'view':'canvas','page':'ronda2'}
json.dump(j,open('root/project/canvas.json','w'),ensure_ascii=False)

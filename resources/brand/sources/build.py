import os,json,marks
from marks import M
os.makedirs('root/project/logos',exist_ok=True)
VBS=json.load(open('bbox.json')) if os.path.exists('bbox.json') else {}
VAR={'evolucion':{'':None,'-blanco':['#fff']},
'esencial':{'':None,'-claro':['#DC5A00','#fff','#fff']},
'linea':{'':None,'-blanco':['#fff','#FFB27A']},
'planeta':{'':None,'-claro':['#F7DED1','#FF8A3D']},
'capas':{'':None},'trinidad':{'':None,'-oro':['#E9C27A','#C9974A','#F3DCAB','#F3DCAB']},
'pixel':{'':None,'-oscuro':['#DC5A00','#DC5A00','#431C5D','#431C5D','#38726C']},'horizonte':{'':None},'facetas':{'':None},'actual':{'':None}}
names=[n for n in M if n!='actual']
for n,v in VAR.items():
    d=M[n][1]
    v['-negro']=['#141422']*max(1,len(d))
    
    
    for k,c in v.items():
        fn=M[n][0]
        if n=='capas' and k=='-negro': fn=lambda c:marks.P(''.join(marks.Ls),c[0],'mask="url(#m)"')+f'<mask id="m" maskUnits="userSpaceOnUse" x="-700" y="-700" width="1400" height="1400"><path fill="#fff" d="M-700-700H700V700H-700z"/>'+marks.P(marks.fit(marks.rot(marks.lens(-280,280,70,85,70))),'#000')+'</mask>'
        open(f'root/project/logos/{n}{k}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VBS.get(n,"-620 -350 1240 760")}">{fn(c or d)}</svg>')
FONTS='family=Inter:wght@400;500;600;700&family=Saira:ital,wght@1,700&family=Outfit:wght@600&family=Comfortaa:wght@600&family=Syne:wght@700&family=Poppins:wght@600&family=Marcellus&family=Pixelify+Sans:wght@600&family=Righteous&family=Chakra+Petch:ital,wght@1,700'
T={ # font css, title, text, bg, ink
'evolucion':("font-family:Saira,sans-serif;font-style:italic;font-weight:700;letter-spacing:.02em",'Evolución','Las seis piezas de siempre, con huecos iguales y puntas suaves.','#FFFFFF','#141422'),
'esencial':("font-family:Outfit,sans-serif;font-weight:600;letter-spacing:-.01em",'Esencial','Solo tres piezas: cúpula, ceja y ojo.','#F7DED1','#431C5D'),
'linea':("font-family:Comfortaa,sans-serif;font-weight:600",'Línea','Un solo grosor de trazo y extremos redondos.','#FFFFFF','#2C5D58'),
'planeta':("font-family:Syne,sans-serif;font-weight:700",'Planeta','La cúpula pasa a ser un planeta y el ojo, su anillo.','#FFFFFF','#431C5D'),
'capas':("font-family:Poppins,sans-serif;font-weight:600;letter-spacing:-.02em",'Capas','Tres formas transparentes que al unirse crean color.','#F4F5F7','#4A2F8A'),
'trinidad':("font-family:Marcellus,serif;letter-spacing:.06em",'Trinidad','Tres pares de franjas que giran alrededor de la pupila.','#FFFFFF','#141422'),
'pixel':("font-family:'Pixelify Sans',sans-serif;font-weight:600",'Píxel','El logo sin inclinar, hecho sprite de videojuego.','#1D1330','#F7DED1'),
'horizonte':("font-family:Righteous,sans-serif;letter-spacing:.02em",'Horizonte','La silueta entera, cortada en franjas de atardecer.','#1D1330','#FFC46B'),
'facetas':("font-family:'Chakra Petch',sans-serif;font-style:italic;font-weight:700",'Facetas','Las mismas piezas talladas en planos rectos.','#FFFFFF','#8A3400')}
W={n:(f"{'Triunity' if n not in('trinidad',) else 'Triunity'} Studios") for n in T}
def page(title,w,h,body):
    return f'''<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?{FONTS.replace('&','&amp;')}&amp;display=swap">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width:{w}px;height:{h}px;box-sizing:border-box;overflow:hidden;font-family:Inter,sans-serif;color:#141422;background:#E6E9F0;padding:72px;display:flex;flex-direction:column;gap:48px">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>'''
img=lambda f,st,alt='':f'<img src="logos/{f}.svg" alt="{alt}" style="display:block;{st}">'
def lock(n,size,ink=None): return f'<div style="{T[n][0]};font-size:{size}px;line-height:1.1;color:{ink or T[n][4]};white-space:nowrap">Triunity Studios</div>'
# ---- Main
c=''
for i,n in enumerate(names,1):
    f,t,d,bg,ink=T[n];dark=bg=='#1D1330';sub='#C9C0DC' if dark else '#4A4A5C'
    c+=f'''<div style="background:{bg};border-radius:20px;padding:32px 36px 30px;display:flex;flex-direction:column;gap:22px">
<div style="height:290px;display:flex;align-items:center;justify-content:center">{img(n,f"height:{290 if n=='trinidad' else 250}px;max-width:100%",f'Propuesta {i}, {t}')}</div>
<div style="display:flex;justify-content:center">{lock(n,42)}</div>
<div style="display:flex;gap:16px;align-items:baseline;margin-top:10px"><h2 style="margin:0;font-size:22px;font-weight:700;color:{'#fff' if dark else '#141422'};white-space:nowrap">{i}. {t}</h2><p style="margin:0;font-size:17px;line-height:1.4;color:{sub}">{d}</p></div>
</div>
'''
main=f'''<div style="display:flex;justify-content:space-between;align-items:center;gap:60px">
<h1 style="margin:0;font-size:68px;line-height:1.05;letter-spacing:-.03em;font-weight:700">Nueve caminos<br>para Triunity Studios</h1>
<div style="display:flex;align-items:center;gap:28px"><div style="font-size:20px;font-weight:600;color:#4A4A5C;text-align:right">Punto de partida:<br>el logo actual</div>{img('actual','width:260px','Logo actual de Triunity Studios')}</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px">
{c}</div>'''
# ---- Mockups
def scene(i,n,bg,inner,ink='#141422'):
    return f'''<div style="height:470px;border-radius:20px;background:{bg};position:relative;overflow:hidden;display:flex;align-items:center;justify-content:center">
{inner}
<div style="position:absolute;left:26px;bottom:20px;font-size:18px;font-weight:600;color:{ink}">{i}. {T[n][1]}</div>
</div>
'''
sh='box-shadow:0 24px 50px rgba(20,20,34,.28)'
S=[]
S.append(scene(1,'evolucion','#C9CED8',f'''<div style="position:absolute;left:36px;top:46px;width:370px;height:216px;border-radius:10px;background:#141422;{sh};display:flex;align-items:center;justify-content:center;transform:rotate(-7deg)">{img('evolucion-blanco','width:210px')}</div>
<div style="position:absolute;left:122px;top:178px;width:370px;height:216px;box-sizing:border-box;border-radius:10px;background:#fff;{sh};transform:rotate(-7deg);padding:28px;display:flex;flex-direction:column;justify-content:space-between"><div style="display:flex;align-items:center;gap:14px">{img('evolucion','width:76px')}{lock('evolucion',25)}</div><div style="font-size:15px;line-height:1.5;color:#3A3A4C"><strong>Guillem Poy</strong><br>triunitystudios.com</div></div>'''))
S.append(scene(2,'esencial','#431C5D',f'''<div style="display:grid;grid-template-columns:88px 190px 88px;grid-template-rows:88px 190px 88px;gap:22px;align-items:center;justify-items:center;margin-top:-44px">'''+''.join((f'<div style="grid-column:2;grid-row:2;width:190px;height:190px;display:flex;align-items:center;justify-content:center"><div style="flex:none;width:190px;height:190px;border-radius:44px;background:#F7DED1;box-shadow:0 20px 50px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center">'+img('esencial','width:152px')+'</div></div>') if k==4 else f'<div style="width:88px;height:88px;border-radius:21px;background:#5B3377;grid-column:{k%3+1};grid-row:{k//3+1}"></div>' for k in range(9))+'</div>','#fff'))
S.append(scene(3,'linea','#DCE7E5',f'''<div style="position:relative;width:280px;height:370px;border-radius:8px 18px 18px 8px;background:#38726C;{sh};transform:rotate(5deg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;margin-top:-10px"><div style="position:absolute;left:0;top:0;bottom:0;width:22px;background:#2C5D58;border-radius:8px 0 0 8px"></div><div style="position:absolute;right:26px;top:0;bottom:0;width:9px;background:#DC5A00"></div>{img('linea-blanco','width:176px;margin-right:12px')}<div style="margin-right:12px">{lock('linea',19,'#fff')}</div></div>'''))
S.append(scene(4,'planeta','#BCCBDE',f'''<div style="width:470px;height:320px;border-radius:14px;background:#F4F5F7;{sh};overflow:hidden;margin-top:-26px"><div style="height:34px;background:#DDE2EB;display:flex;align-items:center;gap:8px;padding:0 14px"><span style="width:11px;height:11px;border-radius:50%;background:#9AA5B8"></span><span style="width:11px;height:11px;border-radius:50%;background:#9AA5B8"></span><span style="width:11px;height:11px;border-radius:50%;background:#9AA5B8"></span><span style="margin-left:12px;font-size:13px;color:#4A4A5C">triunitystudios.com</span></div><div style="display:flex;align-items:center;gap:10px;padding:16px 20px">{img('planeta','width:58px')}{lock('planeta',18)}<span style="margin-left:auto;font-size:13px;color:#3A3A4C">Works</span><span style="font-size:13px;color:#3A3A4C">Blog</span></div><div style="height:230px;background:#431C5D;position:relative">{img('planeta-claro','position:absolute;height:180px;left:0;right:0;margin:0 auto;top:20px')}</div></div>'''))
S.append(scene(5,'capas','#9C7BE0',f'''<div style="width:268px;height:368px;box-sizing:border-box;background:#FFFFFF;{sh};padding:24px;display:flex;flex-direction:column;justify-content:space-between;margin-top:-22px">{img('capas','width:100%;margin-top:30px')}<div>{lock('capas',25)}<div style="font-size:14px;color:#4A4A5C;margin-top:8px">Juegos, web e IA desde Barcelona</div></div></div>''','#1D1330'))
S.append(scene(6,'trinidad','#38726C',f'''<div style="width:310px;height:310px;border-radius:50%;background:#1F1A2B;box-shadow:0 0 0 10px #C9974A,0 0 0 13px #F3DCAB,0 30px 50px 12px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;margin-top:-26px">{img('trinidad-oro','width:236px;margin-top:10px')}</div>''','#fff'))
S.append(scene(7,'pixel','#F7DED1',f'''<div style="width:490px;height:250px;border-radius:60px;background:#DC5A00;{sh};display:flex;align-items:center;justify-content:space-between;padding:0 24px;box-sizing:border-box;margin-top:-26px"><svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><path d="M25 3h20v22h22v20H45v22H25V45H3V25h22z" fill="#1D1330"/></svg><div style="width:280px;height:202px;border-radius:12px;background:#1D1330;border:8px solid #141422;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px">{img('pixel','width:150px')}{lock('pixel',23)}<div style="font-family:'Pixelify Sans',sans-serif;font-size:14px;color:#6FE0CF">PRESS START</div></div><svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><circle cx="50" cy="22" r="17" fill="#1D1330"/><circle cx="20" cy="50" r="17" fill="#1D1330"/></svg></div>'''))
S.append(scene(8,'horizonte','#3A2A52',f'''<div style="margin-top:-30px;display:flex;flex-direction:column;align-items:center"><div style="width:470px;height:282px;border-radius:10px;border:8px solid #0B0714;box-sizing:border-box;background:#1D1330;box-shadow:0 24px 50px rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px">{img('horizonte','width:255px')}{lock('horizonte',30)}</div><div style="width:90px;height:26px;background:#0B0714"></div><div style="width:200px;height:9px;border-radius:5px;background:#0B0714"></div></div>''','#fff'))
S.append(scene(9,'facetas','#AEB9CB',f'''<div style="position:relative;width:440px;height:410px;margin-top:20px"><svg width="440" height="410" viewBox="0 0 440 410" aria-hidden="true" style="position:absolute;inset:0"><path d="M150 14C170 46 270 46 290 14L352 38C388 54 410 92 434 158L362 188L340 146V404H100V146L78 188L6 158C30 92 52 54 88 38Z" fill="#20202E"/><path d="M150 14C170 46 270 46 290 14L278 9C258 32 182 32 162 9Z" fill="#33334A"/><path d="M340 146L331 205V404H340ZM100 146L109 205V404H100Z" fill="#171722"/></svg><div style="position:absolute;left:125px;top:112px;width:190px">{img('facetas','width:190px')}<div style="display:flex;justify-content:center;margin-top:10px">{lock('facetas',21,'#F58A42')}</div></div></div>'''))
mock=f'''<h1 style="margin:0;font-size:60px;line-height:1.05;letter-spacing:-.03em;font-weight:700">Cada propuesta en uso</h1>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px">
{''.join(S)}</div>'''
# ---- Small
rows=''
LIGHT={'pixel':'pixel-oscuro'}
for i,n in enumerate(['actual']+names):
    lab='Actual' if n=='actual' else f'{i}. {T[n][1]}'
    f=LIGHT.get(n,n)
    rows+=f'<div style="display:grid;grid-template-columns:210px repeat(4,1fr) 1.5fr;align-items:center;background:#fff;border-radius:14px;padding:0 28px;height:112px"><div style="font-size:20px;font-weight:600">{lab}</div>'+''.join(f'<div style="display:flex;justify-content:center">{img(f,f"width:{s}px;height:{s}px;object-fit:contain")}</div>' for s in(96,48,32,16))+f'<div style="display:flex;justify-content:center">{img(n+"-negro","width:130px;height:92px;object-fit:contain")}</div></div>\n'
hd='<div style="display:grid;grid-template-columns:210px repeat(4,1fr) 1.5fr;padding:0 28px;font-size:18px;font-weight:600;color:#4A4A5C"><div></div>'+''.join(f'<div style="text-align:center">{x}</div>' for x in('96 px','48 px','32 px','16 px','Una tinta'))+'</div>'
small=f'''<h1 style="margin:0;font-size:60px;line-height:1.05;letter-spacing:-.03em;font-weight:700">¿Aguanta en pequeño?</h1>
<div style="display:flex;flex-direction:column;gap:12px">{hd}
{rows}</div>'''
B={'Main':('Propuestas',1800,1905,main),'Mockups':('En uso',1800,1700,mock),'Tamanos':('Tamaño pequeño y una tinta',1200,1510,small)}
b={};x=0
for k,(t,w,h,body) in B.items():
    open(f'root/project/{k}.dc.html','w').write(page(t,w,h,body)); b[k+'.dc.html']={'x':x,'y':0,'w':w,'h':h,'title':t}; x+=w+80
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2027-01-01T12:00:00Z"},"title":"Rebranding Triunity Studios","launch":{"view":"canvas"},"pages":[],"boards":b,"order":list(b),"notes":{},"designSystems":[]},open('root/project/canvas.json','w'),ensure_ascii=False)

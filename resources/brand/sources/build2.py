import os,json,glob,re,marks2
VBS=json.load(open('bbox.json')) if os.path.exists('bbox.json') else {}
names=['pulido','trazado','redondo','aire','denso','cuatro','parpado','abierto','acento']
os.makedirs('root/project/logos',exist_ok=True)
for f in glob.glob('root/project/logos/*.svg'): os.remove(f)
def put(n,suf,c,acc=None): open(f'root/project/logos/{n}{suf}.svg','w').write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{VBS.get(n,"-620 -500 1240 1000")}">{marks2.body(n,c,acc)}</svg>')
for n in marks2.V:
    put(n,'','#000' if n=='actual' else '#141422','#DC5A00' if n=='acento' else None)
    put(n,'-blanco','#fff','#FF8A3D' if n=='acento' else None)
FONTS='family=Inter:wght@400;500;600;700&family=Saira:wght@600'
TF="font-family:Saira,sans-serif;font-weight:600;letter-spacing:-.005em"
T={n:(TF,t,d,'#FFFFFF','#141422') for n,t,d in [
('pulido','Pulido','Tu logo tal cual, con huecos más regulares y puntas suaves.'),
('trazado','Redibujado','Las mismas piezas hechas con arcos limpios, sin baches.'),
('redondo','Redondeado','Extremos redondos: más cercano y actual.'),
('aire','Con aire','Huecos más anchos para que las franjas respiren.'),
('denso','Compacto','Más peso y huecos finos: más presencia.'),
('cuatro','Dos franjas','Una franja menos. Se lee antes y pesa más.'),
('parpado','Ojo cerrado','Las dos piezas de abajo se unen en una sola.'),
('abierto','Sin iris','Ojo de una pieza y vacío: el más sencillo.'),
('acento','Con acento','El redibujado, con el iris en el naranja de tu web.')]}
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
    f,t,d,bg,ink=T[n];dark=False;sub='#C9C0DC' if dark else '#4A4A5C'
    c+=f'''<div style="background:{bg};border-radius:20px;padding:32px 36px 30px;display:flex;flex-direction:column;gap:22px">
<div style="height:290px;display:flex;align-items:center;justify-content:center">{img(n,f"height:{240}px;max-width:100%",f'Propuesta {i}, {t}')}</div>
<div style="display:flex;justify-content:center">{lock(n,42)}</div>
<div style="display:flex;gap:16px;align-items:baseline;margin-top:10px"><h2 style="margin:0;font-size:22px;font-weight:700;color:{'#fff' if dark else '#141422'};white-space:nowrap">{i}. {t}</h2><p style="margin:0;font-size:17px;line-height:1.4;color:{sub}">{d}</p></div>
</div>
'''
main=f'''<div style="display:flex;justify-content:space-between;align-items:center;gap:60px">
<h1 style="margin:0;font-size:68px;line-height:1.05;letter-spacing:-.03em;font-weight:700">El mismo logo,<br>afinado de nueve formas</h1>
<div style="display:flex;align-items:center;gap:28px"><div style="font-size:20px;font-weight:600;color:#4A4A5C;text-align:right">Logo actual</div>{img('actual','width:260px','Logo actual de Triunity Studios')}</div>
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
S.append(scene(1,'pulido','#C9CED8',f'''<div style="position:absolute;left:36px;top:46px;width:370px;height:216px;border-radius:10px;background:#141422;{sh};display:flex;align-items:center;justify-content:center;transform:rotate(-7deg)">{img('pulido-blanco','width:210px')}</div>
<div style="position:absolute;left:122px;top:178px;width:370px;height:216px;box-sizing:border-box;border-radius:10px;background:#fff;{sh};transform:rotate(-7deg);padding:28px;display:flex;flex-direction:column;justify-content:space-between"><div style="display:flex;align-items:center;gap:14px">{img('pulido','width:76px')}{lock('pulido',25)}</div><div style="font-size:15px;line-height:1.5;color:#3A3A4C"><strong>Guillem Poy</strong><br>triunitystudios.com</div></div>'''))
S.append(scene(2,'cuatro','#431C5D',f'''<div style="display:grid;grid-template-columns:88px 190px 88px;grid-template-rows:88px 190px 88px;gap:22px;align-items:center;justify-items:center;margin-top:-44px">'''+''.join((f'<div style="grid-column:2;grid-row:2;width:190px;height:190px;display:flex;align-items:center;justify-content:center"><div style="flex:none;width:190px;height:190px;border-radius:44px;background:#F7DED1;box-shadow:0 20px 50px rgba(0,0,0,.45);display:flex;align-items:center;justify-content:center">'+img('cuatro','width:152px')+'</div></div>') if k==4 else f'<div style="width:88px;height:88px;border-radius:21px;background:#5B3377;grid-column:{k%3+1};grid-row:{k//3+1}"></div>' for k in range(9))+'</div>','#fff'))
S.append(scene(3,'redondo','#DCE7E5',f'''<div style="position:relative;width:280px;height:370px;border-radius:8px 18px 18px 8px;background:#38726C;{sh};transform:rotate(5deg);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px;margin-top:-10px"><div style="position:absolute;left:0;top:0;bottom:0;width:22px;background:#2C5D58;border-radius:8px 0 0 8px"></div><div style="position:absolute;right:26px;top:0;bottom:0;width:9px;background:#DC5A00"></div>{img('redondo-blanco','width:176px;margin-right:12px')}<div style="margin-right:12px">{lock('redondo',19,'#fff')}</div></div>'''))
S.append(scene(4,'trazado','#BCCBDE',f'''<div style="width:470px;height:320px;border-radius:14px;background:#F4F5F7;{sh};overflow:hidden;margin-top:-26px"><div style="height:34px;background:#DDE2EB;display:flex;align-items:center;gap:8px;padding:0 14px"><span style="width:11px;height:11px;border-radius:50%;background:#9AA5B8"></span><span style="width:11px;height:11px;border-radius:50%;background:#9AA5B8"></span><span style="width:11px;height:11px;border-radius:50%;background:#9AA5B8"></span><span style="margin-left:12px;font-size:13px;color:#4A4A5C">triunitystudios.com</span></div><div style="display:flex;align-items:center;gap:10px;padding:16px 20px">{img('trazado','width:58px')}{lock('trazado',18)}<span style="margin-left:auto;font-size:13px;color:#3A3A4C">Works</span><span style="font-size:13px;color:#3A3A4C">Blog</span></div><div style="height:230px;background:#431C5D;position:relative">{img('trazado-blanco','position:absolute;height:180px;left:0;right:0;margin:0 auto;top:20px')}</div></div>'''))
S.append(scene(5,'acento','#9C7BE0',f'''<div style="width:268px;height:368px;box-sizing:border-box;background:#FFFFFF;{sh};padding:24px;display:flex;flex-direction:column;justify-content:space-between;margin-top:-22px">{img('acento','width:100%;margin-top:30px')}<div>{lock('acento',25)}<div style="font-size:14px;color:#4A4A5C;margin-top:8px">Juegos, web e IA desde Barcelona</div></div></div>''','#1D1330'))
S.append(scene(6,'parpado','#38726C',f'''<div style="width:310px;height:310px;border-radius:50%;background:#1F1A2B;box-shadow:0 0 0 10px #C9974A,0 0 0 13px #F3DCAB,0 30px 50px 12px rgba(0,0,0,.4);display:flex;align-items:center;justify-content:center;margin-top:-26px">{img('parpado-blanco','width:230px')}</div>''','#fff'))
S.append(scene(7,'abierto','#F7DED1',f'''<div style="width:490px;height:250px;border-radius:60px;background:#DC5A00;{sh};display:flex;align-items:center;justify-content:space-between;padding:0 24px;box-sizing:border-box;margin-top:-26px"><svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><path d="M25 3h20v22h22v20H45v22H25V45H3V25h22z" fill="#1D1330"/></svg><div style="width:280px;height:202px;border-radius:12px;background:#1D1330;border:8px solid #141422;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px">{img('abierto-blanco','width:140px')}{lock('abierto',23,'#fff')}<div style="font-size:12px;font-weight:600;color:#FF8A3D">PRESS START</div></div><svg width="70" height="70" viewBox="0 0 70 70" aria-hidden="true"><circle cx="50" cy="22" r="17" fill="#1D1330"/><circle cx="20" cy="50" r="17" fill="#1D1330"/></svg></div>'''))
S.append(scene(8,'aire','#3A2A52',f'''<div style="margin-top:-30px;display:flex;flex-direction:column;align-items:center"><div style="width:470px;height:282px;border-radius:10px;border:8px solid #0B0714;box-sizing:border-box;background:#1D1330;box-shadow:0 24px 50px rgba(0,0,0,.45);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px">{img('aire-blanco','width:230px')}{lock('aire',30,'#fff')}</div><div style="width:90px;height:26px;background:#0B0714"></div><div style="width:200px;height:9px;border-radius:5px;background:#0B0714"></div></div>''','#fff'))
S.append(scene(9,'denso','#AEB9CB',f'''<div style="position:relative;width:440px;height:410px;margin-top:20px"><svg width="440" height="410" viewBox="0 0 440 410" aria-hidden="true" style="position:absolute;inset:0"><path d="M150 14C170 46 270 46 290 14L352 38C388 54 410 92 434 158L362 188L340 146V404H100V146L78 188L6 158C30 92 52 54 88 38Z" fill="#20202E"/><path d="M150 14C170 46 270 46 290 14L278 9C258 32 182 32 162 9Z" fill="#33334A"/><path d="M340 146L331 205V404H340ZM100 146L109 205V404H100Z" fill="#171722"/></svg><div style="position:absolute;left:125px;top:112px;width:190px">{img('denso-blanco','width:190px')}<div style="display:flex;justify-content:center;margin-top:10px">{lock('denso',21,'#fff')}</div></div></div>'''))
S=[S[k] for k in (0,3,2,7,8,1,5,6,4)]
S=[re.sub(r'>\d\. ',f'>{k}. ',x) for k,x in enumerate(S,1)]
mock=f'''<h1 style="margin:0;font-size:60px;line-height:1.05;letter-spacing:-.03em;font-weight:700">Cada propuesta en uso</h1>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:28px">
{''.join(S)}</div>'''
# ---- Small
rows=''
LIGHT={}
for i,n in enumerate(['actual']+names):
    lab='Actual' if n=='actual' else f'{i}. {T[n][1]}'
    f=LIGHT.get(n,n)
    rows+=f'<div style="display:grid;grid-template-columns:210px repeat(4,1fr) 1.5fr;align-items:center;background:#fff;border-radius:14px;padding:0 28px;height:112px"><div style="font-size:20px;font-weight:600">{lab}</div>'+''.join(f'<div style="display:flex;justify-content:center">{img(f,f"width:{s}px;height:{s}px;object-fit:contain")}</div>' for s in(96,48,32,16))+f'<div style="display:flex;justify-content:center;align-items:center;justify-self:center;width:170px;height:92px;border-radius:10px;background:#141422">{img(n+"-blanco","width:112px;height:74px;object-fit:contain")}</div></div>\n'
hd='<div style="display:grid;grid-template-columns:210px repeat(4,1fr) 1.5fr;padding:0 28px;font-size:18px;font-weight:600;color:#4A4A5C"><div></div>'+''.join(f'<div style="text-align:center">{x}</div>' for x in('96 px','48 px','32 px','16 px','En negativo'))+'</div>'
small=f'''<h1 style="margin:0;font-size:60px;line-height:1.05;letter-spacing:-.03em;font-weight:700">¿Aguanta en pequeño?</h1>
<div style="display:flex;flex-direction:column;gap:12px">{hd}
{rows}</div>'''
B={'Main':('Propuestas',1800,1905,main),'Mockups':('En uso',1800,1700,mock),'Tamanos':('Tamaño pequeño y en negativo',1200,1510,small)}
b={};x=0
for k,(t,w,h,body) in B.items():
    open(f'root/project/{k}.dc.html','w').write(page(t,w,h,body)); b[k+'.dc.html']={'x':x,'y':0,'w':w,'h':h,'title':t}; x+=w+80
json.dump({"v":3,"createdOnFiles":{"v":1,"at":"2027-01-01T12:00:00Z"},"title":"Rebranding Triunity Studios","launch":{"view":"canvas"},"pages":[],"boards":b,"order":list(b),"notes":{},"designSystems":[]},open('root/project/canvas.json','w'),ensure_ascii=False)

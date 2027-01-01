import re
s=open('build3.py').read()
exec(s[:s.index("L='root")])
k=dict(g1=30,g2=30,gf=26,gi=28,band=m.p5c,dome=m.p6c)
import numpy as np
def sm(g,sig):
    L=g.exterior;N=int(L.length);p=np.array([L.interpolate(i*L.length/N).coords[0] for i in range(N)])
    w=np.fft.fftfreq(N)*2*np.pi
    gs=lambda v,z:np.fft.ifft(np.fft.fft(v)*np.exp(-(w*z)**2/2)).real
    lo,hi=[np.stack([gs(p[:,i],z) for i in(0,1)],1) for z in(2.5,13)]
    dev=np.hypot(*(lo-hi).T);t=(dev>1.1).astype(float)
    t=np.clip(gs(t,20)*2.6,0,1)[:,None]   # 1 near a tip, 0 on a long curve
    q=lo*t+hi*(1-t);n=max(40,N//5);q=q[(np.arange(n)*N/n).astype(int)]
    o=f'M{q[0][0]:.1f} {q[0][1]:.1f}'
    for i in range(n):
        a,b,c,d=q[i-1],q[i],q[(i+1)%n],q[(i+2)%n];u=b+(c-a)/6;v=c-(d-b)/6
        o+='C'+' '.join(f'{x:.1f}' for x in(*u,*v,*c))
    return o+'Z'
# middle band as a crescent: its thickness only falls towards the tips
bx=np.linspace(-430,460,181);u=(bx-15)/445
bot=-170+68*np.abs(u)**2
top=bot-73*(1-np.abs(u)**2.3)
k['band']=m.Polygon(list(zip(bx,top))+list(zip(bx[::-1],bot[::-1]))).buffer(0)
# dome: same outline, its lower edge follows the new band at an even distance
sw=m.U([m.T_(m.p6c,0,j*6) for j in range(12)]).buffer(.5)
lowr=m.Polygon([(x,y-49) for x,y in zip(bx,top)]+[(460,900),(-430,900)])
k['dome']=m.big(sw.difference(lowr))
for n,r in(('mix-suave',8.5),('mix',12),('mix-mucho',16)):
    m.V[n]=[sm(m.rot(g),6) for g in m.mk(r=r,**k)]
L='root/project/logos/r3-'
for n in('mix-suave','mix','mix-mucho'):
    open(f'{L}{n}.svg','w').write(m.svg3(n)); open(f'{L}{n}-blanco.svg','w').write(m.svg3(n,'#fff'))
open(f'{L}mix-sobre.svg','w').write(m.svg3('mix','#A9AEBD',m.LINE))
img=lambda f,st,alt='':f'<img src="logos/{f}.svg" alt="{alt}" style="display:block;{st}">'
card='background:#fff;border-radius:20px;'
lab=lambda t,d='':f'<div><h2 style="margin:0;font-size:22px;font-weight:700">{t}</h2>'+(f'<p style="margin:6px 0 0;font-size:17px;line-height:1.4;color:#4A4A5C">{d}</p>' if d else '')+'</div>'
name=lambda s,c='#141422':f'<div style="font-family:Saira,sans-serif;font-weight:600;font-size:{s}px;line-height:1.1;color:{c};white-space:nowrap">Triunity Studios</div>'
small=lambda f,t:f'<div style="{card}flex:1;padding:22px 26px;display:flex;flex-direction:column;gap:14px;justify-content:center">{img(f,"width:100%",t)}<div style="font-size:18px;font-weight:600;color:#4A4A5C">{t}</div></div>'
sz=''.join(f'<div style="display:flex;flex-direction:column;align-items:center;gap:12px">{img("r3-mix",f"width:{w}px")}<div style="font-size:16px;color:#4A4A5C">{w} px</div></div>' for w in(96,48,32,16))
body=f'''<h1 style="margin:0;font-size:64px;line-height:1.05;letter-spacing:-.03em;font-weight:700">Puntas redondas + curvas limpias</h1>
<div style="display:grid;grid-template-columns:minmax(0,3fr) minmax(0,1fr);gap:24px">
<div style="{card}padding:56px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:44px">{img("r3-mix","width:1000px","El mix")}{name(84)}</div>
<div style="display:flex;flex-direction:column;gap:24px">{small("r2-actual","Original")}{small("r2-suave","6. Puntas redondas")}{small("r2-curvas","7. Curvas limpias")}</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px">
<div style="{card}padding:36px 40px 30px;display:flex;flex-direction:column;gap:26px">{img("r3-mix-suave","width:100%","Mix con menos redondeo")}{lab("A. Menos redondo","Más cerca del original.")}</div>
<div style="{card}padding:36px 40px 30px;display:flex;flex-direction:column;gap:26px">{img("r3-mix","width:100%","Mix con redondeo medio")}{lab("B. El mix","El de arriba, con la franja central ya afinada.")}</div>
<div style="{card}padding:36px 40px 30px;display:flex;flex-direction:column;gap:26px">{img("r3-mix-mucho","width:100%","Mix con más redondeo")}{lab("C. Más redondo","Más amable. Las puntas se acortan un poco.")}</div>
</div>
<div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:24px">
<div style="background:#141422;border-radius:20px;height:330px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:22px">{img("r3-mix-blanco","width:270px","El mix en blanco")}{name(34,"#fff")}</div>
<div style="background:#DC5A00;border-radius:20px;height:330px;display:flex;align-items:center;justify-content:center"><div style="width:210px;height:210px;border-radius:48px;background:#F7DED1;box-shadow:0 20px 44px rgba(67,28,93,.4);display:flex;align-items:center;justify-content:center">{img("r3-mix","width:160px","El mix como icono de app")}</div></div>
<div style="{card}height:330px;display:flex;align-items:flex-end;justify-content:center;gap:42px;padding-bottom:110px;box-sizing:border-box">{sz}</div>
</div>'''
W,H=1900,2205
open('root/project/Mix.dc.html','w').write(page('Ronda 3: el mix',W,H,body))
j=json.load(open('live.json'))
j['boards']['Mix.dc.html']={'x':0,'y':0,'w':W,'h':H,'title':'Ronda 3: el mix','page':'ronda3'}
if 'Mix.dc.html' not in j['order']: j['order'].append('Mix.dc.html')
if j['pages'][0]['id']!='ronda3': j['pages'].insert(0,{'id':'ronda3','name':'Ronda 3: el mix'})
j['launch']={'view':'canvas','page':'ronda3'}
json.dump(j,open('root/project/canvas.json','w'),ensure_ascii=False)

import numpy as np,potrace,json
from PIL import Image
from shapely.geometry import Polygon
from shapely import affinity
i=Image.open('/home/user/guplem.github.io/resources/images/miscellany/Triunity-Studios.webp').split()[3].resize((2400,1823))
pl=potrace.Bitmap(np.array(i)>127).trace(turdsize=50,alphamax=1.0,opttolerance=0.6)
P=[]
for c in pl:
    pts=[(c.start_point.x,c.start_point.y)];n=0
    for s in c.segments:
        a=np.array(pts[-1]);e=np.array([s.end_point.x,s.end_point.y]);n+=1
        if s.is_corner: pts+= [(s.c.x,s.c.y),tuple(e)]
        else:
            b=np.array([s.c1.x,s.c1.y]);d=np.array([s.c2.x,s.c2.y])
            for t in np.linspace(0,1,30)[1:]: pts.append(tuple((1-t)**3*a+3*(1-t)**2*t*b+3*(1-t)*t*t*d+t**3*e))
    g=Polygon(pts).buffer(0); P.append(g); print(n,g.area/4,[round(x/2) for x in g.bounds])
# tilt frame: origin = middle of the long axis, 1 unit=1px@1200
out=[]
for g in P:
    g=affinity.scale(g,.5,.5,origin=(0,0)); g=affinity.translate(g,-585,-464); g=affinity.rotate(g,26.9,origin=(0,0)); out.append(g)
json.dump([list(g.exterior.coords) for g in out],open('pieces.json','w'))
svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="-700 -450 1400 900" width="1400" height="900"><rect x="-700" y="-450" width="1400" height="900" fill="#fff"/>'
for k in range(-600,700,100): svg+=f'<path d="M{k} -450V450M-700 {k}H700" stroke="#9cf"/><text x="{k}" y="-430" font-size="18">{k}</text><text x="-690" y="{k}" font-size="18">{k}</text>'
for n,g in enumerate(out):
    svg+='<path opacity=".8" d="M'+'L'.join(f'{x:.1f} {y:.1f}' for x,y in g.exterior.coords)+f'Z"/><text fill="red" font-size="40" x="{g.centroid.x}" y="{g.centroid.y}">{n}</text>'
open('tilt.svg','w').write(svg+'</svg>')

"""The melodies. One list of beats moves both the sound and the picture, so they can never drift apart.
Each: step (seconds of one beat), eye + five pieces, the two clicks of the blink, Tri-u-ni-ty, Stu-dios. (beat, midi note)"""
import json
LEAD=.5
M={
 'saltarina':dict(step=.125,eye=(0,74),pieces=[(3,78),(6,81),(8,78),(10,83),(12,81)],blink=(14,15),name=[(19,81),(21,83),(22,86),(24,90)],end=[(27,88),(30,86)],bass=[(0,50),(6,55),(12,57),(19,55),(24,57),(30,50)],chord=(62,66,69,74)),
 'trio':dict(step=.16,eye=(0,69),pieces=[(1,74),(2,76),(4,69),(5,74),(6,78)],blink=(8,9),name=[(12,78),(13,81),(14,83),(16,81)],end=[(18,76),(20,74)],bass=[(0,50),(4,47),(8,55),(12,55),(16,57),(20,50)],chord=(57,62,66,69)),
 'nana':dict(step=.19,eye=(0,81),pieces=[(2,78),(3,74),(5,83),(7,81),(8,78)],blink=(10,10.6),name=[(13,76),(14,78),(15,81),(16,83)],end=[(18,81),(20,86)],bass=[(0,50),(5,55),(10,52),(13,57),(18,57),(20,50)],chord=(62,66,69,78)),
 'antigua':dict(step=.14,eye=(0,74),pieces=[(3,81),(5,79),(6,77),(9,79),(11,81)],blink=(13,14),name=[(18,81),(20,84),(21,86),(24,81)],end=[(27,79),(30,74)],bass=[(0,50),(6,48),(11,45),(18,53),(24,48),(30,50)],chord=(57,62,69,74)),
}
def score(n):
    m=M[n];at=lambda b:round(LEAD+b*m['step'],4)
    return dict(step=m['step'],eye=at(m['eye'][0]),pieces=[at(b) for b,_ in m['pieces']],blink=[at(b) for b in m['blink']],name=[at(b) for b,_ in m['name']],end=[at(b) for b,_ in m['end']],
      notes=[[at(b),k] for b,k in [m['eye'],*m['pieces'],*m['name'],*m['end']]],bass=[[at(b),k] for b,k in m['bass']],chord=m['chord'])
S={n:score(n) for n in M}
if __name__=='__main__':
    open('score.js','w').write('// Made by score.py.\nexport const SCORE='+json.dumps(S,separators=(',',':'))+';\n')
    for n,s in S.items():print(n,'pieces',s['pieces'],'blink',s['blink'],'name',s['name'],'end',s['end'])

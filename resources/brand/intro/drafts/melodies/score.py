"""The melodies. One list of beats moves both the sound and the picture, so they can never drift apart.
Each: step (seconds of one beat), eye + five pieces, the two clicks of the blink, Tri-u-ni-ty, Stu-dios. (beat, midi note)"""
import json
LEAD=.5
# All of them keep the rhythm of "trio". `voice` says how the sound is made, and `bounce` how much the picture swings.
def T(step,eye,pieces,name,end,bass,chord,voice,bounce=.45):
    z=lambda beats,notes:list(zip(beats,notes))
    return dict(step=step,eye=(0,eye),pieces=z((1,2,4,5,6),pieces),blink=(8,9),name=z((12,13,14,16),name),end=z((18,20),end),bass=bass,chord=chord,voice=voice,bounce=bounce)
M={
 'sobrio':T(.155,62,(69,74,62,69,76),(74,74,76,69),(72,74),[(0,38),(4,38),(8,43),(12,46),(16,48),(20,38)],(50,57,62,64,69),'wood'),
 'digital':T(.15,57,(62,69,57,64,69),(74,69,74,76),(79,81),[(0,38),(4,38),(8,41),(12,43),(16,45),(20,38)],(50,57,62,64,69),'digital'),
 'profundo':T(.17,50,(57,62,50,57,65),(62,65,67,69),(67,74),[(0,38),(4,34),(8,34),(12,41),(16,36),(20,38)],(50,57,62,69),'deep',.35),
 'percusion':T(.15,50,(50,57,45,50,57),(62,62,62,62),(69,74),[(0,38),(4,38),(12,38),(16,38),(20,38)],(50,57,62),'click',.45),
 'trio':T(.16,69,(74,76,69,74,78),(78,81,83,81),(76,74),[(0,50),(4,47),(8,55),(12,55),(16,57),(20,50)],(57,62,66,69),'old',1),
}
def score(n):
    m=M[n];at=lambda b:round(LEAD+b*m['step'],4)
    return dict(step=m['step'],voice=m['voice'],bounce=m['bounce'],eye=at(m['eye'][0]),pieces=[at(b) for b,_ in m['pieces']],blink=[at(b) for b in m['blink']],name=[at(b) for b,_ in m['name']],end=[at(b) for b,_ in m['end']],
      notes=[[at(b),k] for b,k in [m['eye'],*m['pieces'],*m['name'],*m['end']]],bass=[[at(b),k] for b,k in m['bass']],chord=m['chord'])
S={n:score(n) for n in M}
if __name__=='__main__':
    open('score.js','w').write('// Made by score.py.\nexport const SCORE='+json.dumps(S,separators=(',',':'))+';\n')
    for n,s in S.items():print(n,'pieces',s['pieces'],'blink',s['blink'],'name',s['name'],'end',s['end'])

"""The sound of the Triunity Studios opening, made from nothing. Every time below is a moment of the scene "Mirada"."""
import numpy as np, subprocess, sys
SR=48000; LONG=6.8; N=int(SR*LONG); rng=np.random.default_rng(3)
T=np.arange(N)/SR
hz=lambda n:440*2**((n-69)/12)
def put(mix,at,mono,gain=1,pan=0):
    i=int(at*SR);k=min(len(mono),N-i);a=(pan+1)*np.pi/4
    mix[i:i+k,0]+=mono[:k]*gain*np.cos(a)*1.414;mix[i:i+k,1]+=mono[:k]*gain*np.sin(a)*1.414
def edge(x,a=.002,z=.05):
    n,m=int(a*SR),int(z*SR);x[:n]*=np.linspace(0,1,n)**2;x[-m:]*=np.linspace(1,0,m)**2;return x
def modes(f,long,parts,attack=.002):
    "a struck or plucked thing: each partial has its own loudness and decay"
    t=np.arange(int(long*SR))/SR;y=np.zeros_like(t)
    for r,g,d in parts:
        if f*r<16000:y+=g*np.sin(2*np.pi*f*r*t+rng.uniform(0,.4))*np.exp(-t/d)
    return edge(y,attack,.2)
HARP=[(r,r**-1.5*(1 if r%2 else .7),2.2/r**.75) for r in range(1,12)]
BELL=[(1,1,2.6),(2.0,.38,1.9),(3.01,.16,1.1),(4.17,.09,.7),(5.43,.05,.4)]
WOOD=[(1,1,.62),(3.93,.26,.16),(9.6,.07,.05)]
def noise(long,lo,hi,shape,wide=.55):
    "air: noise through a soft band that moves from lo to hi"
    n=int(long*SR);h=512;w=np.hanning(2*h);out=np.zeros(n+4*h);fr=np.fft.rfftfreq(2*h,1/SR)+1
    for i in range(0,n+h,h):
        k=min(1,i/n);c=lo*(hi/lo)**k;s=np.fft.rfft(rng.standard_normal(2*h)*w**.5)*np.exp(-.5*(np.log2(fr/c)/wide)**2)
        out[i:i+2*h]+=np.fft.irfft(s)*w**.5
    out=out[:n];k=np.linspace(0,1,n);return edge(out/np.abs(out).max()*shape(k),.01,.02)
swell=lambda p,q=2:lambda k:np.where(k<p,(k/p)**q,((1-k)/(1-p))**1.6)
def room(x,long=2.4,share=.25,dark=3800):
    n=int(long*SR);t=np.arange(n)/SR;L=N+n;out=x.copy()
    for c in(0,1):
        ir=rng.standard_normal(n)*np.exp(-t*6.9/long);ir[:int(.012*SR)]=0
        F=np.fft.rfft(ir);fr=np.fft.rfftfreq(n,1/SR);ir=np.fft.irfft(F/(1+(fr/dark)**2)*(fr/(fr+160)),n);ir/=np.sqrt((ir**2).sum())
        out[:,c]+=share*np.fft.irfft(np.fft.rfft(x[:,c],L)*np.fft.rfft(ir,L),L)[:N]
    return out
def low(f,long,d):t=np.arange(int(long*SR))/SR;return edge(np.sin(2*np.pi*(f*t+f*.35*.06*(1-np.exp(-t/.06))))*np.exp(-t/d),.006,.1)

def marimba(f,long=1.9,hard=1.):
    "a rosewood bar with its tube: the tone is long, the click of the mallet is short"
    low=np.clip(f/440,.4,3);d=.95/low**.75
    y=modes(f,long,[(1,1,d),(1.002,.25,d*.6),(3.94,.23*hard,d*.2),(9.7,.07*hard,d*.07),(2,.05,d*.5)],.0012)
    n=int(.03*SR);y[:n]+=rng.standard_normal(n)*np.exp(-np.arange(n)/SR/.004)*.05*hard;return y
def shaker(g):n=int(.07*SR);x=rng.standard_normal(n);x=np.diff(np.diff(x,prepend=0),prepend=0);return edge(x/np.abs(x).max()*np.exp(-np.arange(n)/SR/.016),.004,.01)*g
def block(f):return modes(f,.25,[(1,1,.032),(2.71,.45,.014),(5.1,.15,.006)],.0008)
def song(s,swing=1):
    m=np.zeros((N,2));dry=np.zeros((N,2));e=s['step'];last=s['end'][1]
    put(m,s['eye']-.42,noise(.46,400,1900,swell(.9)),.07)                                 # the eye opens into its first note
    put(m,s['blink'][1]+.02,noise(max(.3,s['name'][0]-s['blink'][1]),420,1500,swell(.8)),.055,.1)   # the symbol makes room for the name
    n=s['notes'];pan=[0,-.45,.45,-.25,.05,.25,-.25,-.1,.1,.25,0,.1]
    for i,(at,k) in enumerate(n):
        g=(.5,.44,.46,.44,.48,.5,.5,.48,.5,.56,.5,.62)[i];put(m,at,marimba(hz(k)),g,pan[i])
        if i>5:put(m,at,marimba(hz(k-12),1.8,.5),.26,-pan[i])                              # the name has two hands
    for at,k in s['bass']:put(m,at,marimba(hz(k),2.4,.35),.5);put(m,at,low(hz(k-12),.7,.2),.26)
    for i,k in enumerate(s['chord']):put(m,last+.012*i,marimba(hz(k),2.6,.5),.24,-.5+.33*i)
    put(m,last+e*2,marimba(hz(n[-1][1]+12),1.6,.6),.1,.35)                                  # a small answer, far away
    for at,f,g in zip(s['blink'],(980,1310),(.34,.3)):put(dry,at,block(f),g,-.1 if f<1000 else .1)
    at=s['eye']+2*e;j=0
    while at<last-.01:put(dry,at,shaker(.035 if j%2 else .055),1,.35);at+=2*e;j+=1
    return room(m,1.7,.2,4200)+dry

def synth(f,long,d,bright):
    "a soft electronic pluck: the high partials close first, as a filter does"
    t=np.arange(int(long*SR))/SR;y=np.zeros_like(t)
    for r in range(1,int(min(24,9000/f))):y+=np.sin(2*np.pi*f*r*t*(1+.0006*(r%2)))/r*np.exp(-t/d*(1+(r-1)/bright))
    return edge(y*.6,.002,.1)
def kick(f,d):
    t=np.arange(int(1.6*SR))/SR;return edge(np.sin(2*np.pi*(f*t+f*.045*(1-np.exp(-t/.03))))*np.exp(-t/d),.002,.1)
def bloom(notes,at,rise,fall,bright):
    y=np.zeros((N,2));e=np.clip((T-at)/rise,0,1);e=e*e*(3-2*e)*np.exp(-np.clip(T-at-rise,0,None)/fall)
    for n in notes:
        for d,p in((-.06,-.8),(.05,.8)):
            w=2*np.pi*hz(n+d)*T;x=sum(np.sin(w*r+r)*r**-1.5*np.exp(-(r-1)/bright) for r in range(1,10));k=(p+1)*np.pi/4;y+=np.c_[x*e*np.cos(k),x*e*np.sin(k)]
    return y/len(notes)
def master(x,deep,bright):
    "balance, so that a phone plays it too: less below 130 Hz, more wood and air above 700 Hz"
    f=np.fft.rfftfreq(N,1/SR)+1;k=np.log2(f);up=lambda c,w:1/(1+np.exp(-(k-np.log2(c))/w))
    g=10**((deep*(1-up(130,.25))+bright*.6*up(700,.4)+bright*.6*up(2400,.4))/20)
    return np.fft.irfft(np.fft.rfft(x,axis=0)*g[:,None],N,axis=0)
def new(s):
    v=s['voice']
    if v=='old':return song(s)
    m=np.zeros((N,2));dry=np.zeros((N,2));e=s['step'];last=s['end'][1];n=s['notes'];pan=[0,-.4,.4,-.3,.1,.3,-.2,0,.1,.2,0,0]
    wood,el,hit,sub,tail,wet=dict(wood=(1,.0,.5,.45,.3,.2),digital=(.55,.34,.75,.6,.5,.26),deep=(.9,.12,1,.75,.6,.36),click=(.85,.1,.8,.5,.22,.16))[v]
    put(m,s['eye']-.42,noise(.46,260,1300,swell(.92)),.06)
    put(m,s['blink'][1]+.02,noise(max(.3,s['name'][0]-s['blink'][1]),300,1200,swell(.82)),.05)
    for i,(at,k) in enumerate(n):
        g=(.46,.42,.46,.42,.44,.5,.5,.42,.46,.52,.5,.64)[i]
        if v=='click' and i<6:                                                            # tuned wood with almost no song
            put(dry,at,block(hz(k+24)),.3,pan[i]);put(m,at,modes(hz(k),.5,[(1,1,.13),(2.76,.3,.04),(5.4,.1,.012)],.001),.5,pan[i]);continue
        put(m,at,marimba(hz(k),1.5,.8),g*wood,pan[i])
        if i>5 or v=='deep':put(m,at,marimba(hz(k-12),1.7,.45),g*.6*wood,-pan[i])
        if el:put(m,at,synth(hz(k),1.2,.34,3.2),g*el,-pan[i]*.6);put(m,at+1.5*e,synth(hz(k),.9,.2,2),g*el*.28,-.7 if i%2 else .7)   # and its echo on the beat
    for at,k in s['bass']:
        big=at>=last-.01;put(dry,at,kick(hz(k),.5 if big else .15),hit*(.62 if big else .34));put(m,at,marimba(hz(k+12),2,.3),.34*wood)
        if sub and not big:put(dry,at,synth(hz(k),.9,.3,1.4),.2*sub)
    at=s['end'][1];put(m,at-.62,noise(.62,500,2600,swell(.985,3)),.06 if v!='click' else .03)     # the air is drawn in before the last note
    for i,k in enumerate(s['chord']):put(m,at,marimba(hz(k),2.4,.4),.2*wood,-.6+.3*i)
    m+=bloom(s['chord'],at-.01,.05,.95,2.2 if v=='digital' else 1.2)*tail*.5;put(dry,at,synth(hz(s['bass'][-1][1]),2.2,.8,1.3),.34*sub)
    for at,f,g in zip(s['blink'],(780,1040),(.34,.3)):put(dry,at,block(f),g,-.1 if f<1000 else .1)
    return master(room(m,2.4 if v=='deep' else 1.6,wet,5200)+dry,dict(wood=-1,digital=-1,deep=-11,click=-13)[v],dict(wood=9,digital=8,deep=12,click=10)[v])
def measure(f):return subprocess.run(['ffmpeg','-hide_banner','-i',f,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
def save(f,y):
    w=wave.open(f,'wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes());w.close()
if __name__=='__main__':
    import wave,re
    from score import S
    for name,s in S.items():
        y=new(s);end=s['end'][1]+2.3;y*=np.clip((end-T)/.5,0,1)[:,None]**1.5;y=y[:int(end*SR)];y*=.7/np.abs(y).max();save(name+'.wav',y)
        r=measure(name+'.wav');I=float(re.findall(r'I:\s+(-[\d.]+) LUFS',r)[-1]);pk=float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',r)[-1]);g=min(-17-I,-1.5-pk);save(name+'.wav',y*10**(g/20))
        mono=np.abs(y).sum(1);h=int(.004*SR);en=np.array([mono[i:i+h].mean() for i in range(0,len(mono)-h,h)]);late=[]
        for at,_ in s['notes']:
            i=int((at-.03)*SR/h);w=np.diff(en[i:i+20]);late.append(round((i+int(w.argmax())+1)*h/SR-at,3))
        print(name,'LUFS %.1f peak %.1f gain %.1f long %.2f'%(I+g,pk+g,g,end),'onset error',late)

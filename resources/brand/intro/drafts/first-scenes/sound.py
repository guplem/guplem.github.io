"""The sound of the Triunity Studios opening, made from nothing. Every time below is a moment of the scene "Mirada"."""
import numpy as np, subprocess, sys
SR=48000; LONG=6.2; N=int(SR*LONG); rng=np.random.default_rng(3)
T=np.arange(N)/SR
OPEN,PIECES,SHUT,LETTERS,NAME,END=.08,[.5,.55,.56,.66,.76],1.57,1.85,2.4,4.65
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
def pad(notes,start,rise,fall,bright=1):
    "a warm held chord. It opens slowly, as the eye does"
    e=np.clip((T-start)/rise,0,1);e=e*e*(3-2*e);f=np.clip((LONG-.15-T)/fall,0,1);e*=f*f*(3-2*f);y=np.zeros((N,2))
    for n in notes:
        for d,p in((-.05,-.7),(.04,.7),(0,0)):
            x=np.zeros(N);w=2*np.pi*hz(n+d)*T+rng.uniform(0,6)
            for r in range(1,9):x+=np.sin(w*r+.3*np.sin(2*np.pi*.23*T+p))*r**-1.9*e**(1+(r-1)*.45/bright)
            a=(p+1)*np.pi/4;y+=np.c_[x*np.cos(a),x*np.sin(a)]
    return y/len(notes)/3
def room(x,long=2.4,share=.25,dark=3800):
    n=int(long*SR);t=np.arange(n)/SR;L=N+n;out=x.copy()
    for c in(0,1):
        ir=rng.standard_normal(n)*np.exp(-t*6.9/long);ir[:int(.012*SR)]=0
        F=np.fft.rfft(ir);fr=np.fft.rfftfreq(n,1/SR);ir=np.fft.irfft(F/(1+(fr/dark)**2)*(fr/(fr+160)),n);ir/=np.sqrt((ir**2).sum())
        out[:,c]+=share*np.fft.irfft(np.fft.rfft(x[:,c],L)*np.fft.rfft(ir,L),L)[:N]
    return out
def low(f,long,d):t=np.arange(int(long*SR))/SR;return edge(np.sin(2*np.pi*(f*t+f*.35*.06*(1-np.exp(-t/.06))))*np.exp(-t/d),.006,.1)
def air(m,g):
    put(m,OPEN-.06,noise(.75,350,1700,swell(.7)),.16*g)                       # the eye opens
    for i,(at,p) in enumerate(zip(PIECES,(-.55,.55,-.15,.1,.3))):put(m,at-.05,noise(.62,2400-180*i,620,swell(.16)),.085*g,p)   # each piece goes out
def blink(m,f,g):
    put(m,SHUT-.075,modes(f,.3,[(1,1,.03),(2.7,.4,.012)]),g,-.08);put(m,SHUT+.055,modes(f*1.335,.3,[(1,1,.035),(2.7,.35,.012)]),g*.8,.08)
# Three notes, because the name means three. The last one comes with the word "Studios".
MOTIF=[(LETTERS+.06,62),(LETTERS+.3,69),(NAME+.06,78)]
def cuerda():
    m=np.zeros((N,2));m+=pad([38,50,57,62,66],OPEN,1.9,1.7)*.5;air(m,.8);put(m,PIECES[0]+.03,low(73.4,1.1,.3),.3);blink(m,1150,.06)
    for i,n in enumerate((50,57,62,64,69)):put(m,PIECES[0]+.07*i,modes(hz(n),2.5,HARP,.003),.07,-.4+.2*i)
    for i,(at,n) in enumerate(MOTIF):put(m,at,modes(hz(n),3.6,HARP,.003),(.26,.26,.3)[i],(-.2,0,.15)[i]);put(m,at,modes(hz(n-12),3.2,HARP,.004),.11,0)
    put(m,MOTIF[2][0],low(73.4,1.9,.7),.26);put(m,MOTIF[2][0]+.02,modes(hz(50),3.5,HARP,.004),.16);return room(m,2.6,.3)
def cristal():
    m=np.zeros((N,2));m+=pad([50,57,64,66],OPEN+.1,2.2,1.9,.7)*.34;air(m,1);blink(m,2100,.035)
    for i in range(8):put(m,LETTERS+.1+i*.05,modes(hz((74,76,78,81,83,86,88,90)[i]),1.5,BELL,.004),.028,-.45+.13*i)
    for i,(at,n) in enumerate(MOTIF):put(m,at,modes(hz(n+12),3.6,BELL,.005),(.15,.15,.19)[i],(-.25,.05,.2)[i])
    put(m,MOTIF[2][0],low(73.4,2,.8),.24);put(m,MOTIF[2][0],modes(hz(62),3.5,BELL,.02),.12);return room(m,3.4,.5,5200)
def madera():
    m=np.zeros((N,2));m+=pad([38,50,57],OPEN,1.6,1.8,.6)*.34;air(m,.55);put(m,PIECES[0]+.02,low(65,.8,.16),.5);blink(m,820,.14)
    for i,(at,n) in enumerate(zip(PIECES,(50,57,62,64,69))):put(m,.5+i*.085,modes(hz(n),1.2,WOOD,.0015),.15,(-.5,.5,-.2,.1,.3)[i])
    for i,(at,n) in enumerate(MOTIF):
        put(m,at,modes(hz(n),1.8,WOOD,.0015),(.36,.36,.42)[i],(-.2,0,.15)[i]);put(m,at,modes(hz(n-12),1.8,WOOD,.002),.2)
    put(m,MOTIF[2][0],low(73.4,1.6,.45),.45);put(m,MOTIF[2][0]+.01,modes(hz(74),2.2,WOOD,.002),.16,.3);return room(m,1.9,.24)
def sing(n,start,rise,stop,fall,vowel=((700,110,1),(1150,140,.55),(2700,240,.18))):
    "a soft choir: many partials under the shape of an open mouth, each voice a little late and a little off"
    y=np.zeros((N,2))
    for v in range(5):
        d=rng.uniform(-.12,.12);at=start+rng.uniform(0,.07);e=np.clip((T-at)/rise,0,1);e=e*e*(3-2*e);q=np.clip((stop-T)/fall,0,1);e*=q*q*(3-2*q)
        w=2*np.pi*hz(n+d)*T+.9*np.sin(2*np.pi*(4.6+v*.17)*T+v)*hz(n)/220*.25;x=np.zeros(N)
        for r in range(1,int(5000/hz(n))):
            f=hz(n)*r;x+=np.sin(w*r+rng.uniform(0,6))*r**-.7*(sum(g*np.exp(-.5*((f-c)/b)**2) for c,b,g in vowel)+.05/r)
        p=(v-2)/2.6;k=(p+1)*np.pi/4;y+=np.c_[x*e*np.cos(k),x*e*np.sin(k)]
    return y/5
def voces():
    m=np.zeros((N,2));air(m,.9);m+=sing(50,OPEN,1.1,5.9,1.5)*.5+sing(57,PIECES[0],.8,5.9,1.5)*.45;blink(m,1300,.035)
    for i,(at,n) in enumerate(MOTIF):m+=sing(n-(12 if n>75 else 0),at-.05,.2,6,1.6)*(.4,.42,.55)[i]
    m+=sing(64,MOTIF[2][0],.5,6,1.6)*.22
    put(m,MOTIF[2][0],modes(hz(78),3.4,BELL,.01),.05,.2);put(m,MOTIF[2][0],low(73.4,2,.8),.14);return room(m,3.6,.5,3200)
def cine():
    m=np.zeros((N,2));air(m,1.3)
    m+=pad([26,38,45],OPEN,1.5,1.9,.9)*.55;put(m,PIECES[0],low(49,1.7,.5),.7)
    k=noise(MOTIF[2][0]-1.55,300,3000,swell(.97,3));put(m,1.55,k,.13)                     # the air before the last note
    for i,(at,n) in enumerate(MOTIF[:2]):put(m,at,modes(hz(n-12),3,HARP,.01),.17);put(m,at,modes(hz(n),3,HARP,.01),.1)
    blink(m,620,.07);at=MOTIF[2][0];put(m,at,low(36.7,2.8,1.1),.8);put(m,at,low(73.4,2,.6),.45)
    e=pad([38,45,50,54,57,62,66],at-.04,.22,1.9,1.5);m+=e*1.25;put(m,at,modes(hz(66),3.4,HARP,.006),.16);put(m,at,modes(hz(78),3.4,BELL,.006),.07);return room(m,3.2,.42,3400)
def suspiro():
    m=np.zeros((N,2));air(m,1.7);blink(m,1500,.05)
    put(m,LETTERS-.05,noise(.75,500,2600,swell(.45)),.10,.25)                            # the letters come up
    put(m,MOTIF[2][0],modes(hz(62),3.6,BELL,.012),.2);put(m,MOTIF[2][0]+.015,modes(hz(69),3.4,BELL,.015),.1,.2);put(m,MOTIF[2][0],low(73.4,1.8,.7),.16);return room(m,2.8,.42)
def loud(y):return subprocess.run(['ffmpeg','-hide_banner','-i',y,'-af','ebur128=peak=true','-f','null','-'],capture_output=True,text=True).stderr
if __name__=='__main__':
    import wave,re
    for f in(cuerda,cristal,madera,voces,cine,suspiro):
        y=f();y-=y.mean(0);y*=10**(-3/20)/np.abs(y).max();e=np.clip((LONG-T)/.5,0,1)[:,None];y*=e
        for _ in range(2):
            w=wave.open(f'{f.__name__}.wav','wb');w.setnchannels(2);w.setsampwidth(2);w.setframerate(SR);w.writeframes((np.clip(y,-1,1)*32767).astype('<i2').tobytes());w.close()
            s=loud(f'{f.__name__}.wav');I=float(re.findall(r'I:\s+(-[\d.]+) LUFS',s)[-1]);pk=float(re.findall(r'Peak:\s+(-?[\d.]+) dBFS',s)[-1]);g=min(-19-I,-1.5-pk)
            if _==0:y*=10**(g/20)
        subprocess.run(['ffmpeg','-y','-loglevel','error','-i',f'{f.__name__}.wav','-b:a','192k',f'{f.__name__}.mp3'],check=True)
        r=[20*np.log10(np.sqrt((y[int(a*SR):int((a+.25)*SR)]**2).mean())+1e-9) for a in np.arange(0,6.2,.25)]
        print(f.__name__,'LUFS',I,'peak',pk,'rms/0.25s',' '.join(f'{v:.0f}' for v in r))

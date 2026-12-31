import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__)))).replace('\\','/')
for _d in ('shots','gshots','vshots3','vbuild'): _os.makedirs(ROOT+'/build/'+_d,exist_ok=True)
import json, subprocess, os, sys, numpy as np, cv2
from PIL import Image, ImageDraw, ImageFont, ImageFilter
W,H,FPS=1080,1920,30
D=ROOT+'/build/vbuild/'; os.makedirs(D,exist_ok=True)
FONT_DIR=_os.environ.get('FONT_DIR','/usr/share/fonts/truetype/google-fonts');FB=FONT_DIR+'/Poppins-Bold.ttf'; FS=FONT_DIR+'/Poppins-SemiBold.ttf'
FM=FONT_DIR+'/Poppins-Medium.ttf'
if not os.path.exists(FS): FS=FB
if not os.path.exists(FM): FM=FS
ROSE=(226,51,107); ROSE2=(194,24,91); INK=(43,27,36)
shots=json.load(open(ROOT+'/build/vshots3/shots.json',encoding='utf-8'))
ICON=Image.open(ROOT+'/app/assets/icon.png').convert('RGBA')
def bg():
    y=np.linspace(0,1,H)[:,None,None]; a=np.array([255,245,248]); b=np.array([253,222,233])
    return Image.fromarray((a*(1-y)+b*y).repeat(W,1).astype(np.uint8))
BG=bg()
def wrap(d,text,font,maxw):
    words=text.split(); lines=[]; cur=''
    for w in words:
        t=(cur+' '+w).strip()
        if d.textlength(t,font=font)<=maxw: cur=t
        else: lines.append(cur); cur=w
    lines.append(cur); return lines
def ctext(d,y,text,font,fill,maxw=960,lh=1.25):
    lines=wrap(d,text,font,maxw); s=font.size
    for i,l in enumerate(lines):
        d.text((W/2,y+i*s*lh),l,font=font,fill=fill,anchor='ma')
    return y+len(lines)*s*lh
PH_S=0.92; PW,PHh=int(720*PH_S),int(1480*PH_S); BZ=16
PX=(W-PW)//2; PY=H-PHh-70
def phone(img):
    sc=Image.open(img).convert('RGB').resize((PW,PHh),Image.LANCZOS)
    fr=Image.new('RGBA',(PW+2*BZ,PHh+2*BZ),(0,0,0,0)); d=ImageDraw.Draw(fr)
    d.rounded_rectangle([0,0,PW+2*BZ-1,PHh+2*BZ-1],radius=70,fill=INK+(255,))
    m=Image.new('L',(PW,PHh),0); ImageDraw.Draw(m).rounded_rectangle([0,0,PW-1,PHh-1],radius=54,fill=255)
    fr.paste(sc,(BZ,BZ),m); return fr
def shadow(size,r=70):
    s=Image.new('RGBA',(size[0]+80,size[1]+80),(0,0,0,0)); ImageDraw.Draw(s).rounded_rectangle([40,50,size[0]+40,size[1]+40],radius=r,fill=(150,30,80,70))
    return s.filter(ImageFilter.GaussianBlur(22))
SH=shadow((PW+2*BZ,PHh+2*BZ))
def header(im,step):
    d=ImageDraw.Draw(im)
    ic=ICON.resize((72,72),Image.LANCZOS); im.paste(ic,(60,60),ic)
    d.text((148,64),'Sakhi',font=ImageFont.truetype(FB,40),fill=ROSE2)
    d.text((148,110),'How to use the app',font=ImageFont.truetype(FM,24),fill=(110,90,101))
    if step:
        f=ImageFont.truetype(FS,30); tw=d.textlength(step,font=f)
        x0=(W-tw)/2-28; d.rounded_rectangle([x0,176,x0+tw+56,232],radius=28,fill=ROSE)
        d.text((W/2,204),step,font=f,fill='white',anchor='mm')
def shot_frame(s):
    im=BG.copy().convert('RGBA'); header(im,s['scene'])
    d=ImageDraw.Draw(im); ctext(d,262,s['cap'],ImageFont.truetype(FB,50),INK,maxw=980)
    im.alpha_composite(SH,(PX-BZ-40,PY-BZ-40)); im.alpha_composite(phone(s['img']),(PX-BZ,PY-BZ))
    return np.array(im.convert('RGB'))[:,:,::-1].copy()
def card(title,sub,big=None,bigsize=200):
    im=BG.copy().convert('RGBA'); d=ImageDraw.Draw(im)
    ic=ICON.resize((220,220),Image.LANCZOS); im.paste(ic,((W-220)//2,520),ic)
    y=800
    if big: d.text((W/2,y),big,font=ImageFont.truetype(FB,bigsize),fill=ROSE,anchor='ma'); y+=bigsize*1.25
    y=ctext(d,y,title,ImageFont.truetype(FB,78),INK)
    ctext(d,y+30,sub,ImageFont.truetype(FM,40),(110,90,101),maxw=900,lh=1.4)
    return np.array(im.convert('RGB'))[:,:,::-1].copy()
def tapmap(t):  # screen px (720x1480 space) -> video px
    return int(PX+t[0]*PW/720), int(PY+t[1]*PHh/1480)
def draw_tap(fr,pos,t):
    # t seconds since tap start
    if t<0: return fr
    x,y=pos; out=fr.copy(); ov=fr.copy()
    appear=min(1,t/0.25); press=0.82 if 0.35<t<0.6 else 1.0
    r=int(40*press)
    cv2.circle(ov,(x,y),r,(107,51,226),-1,cv2.LINE_AA)
    out=cv2.addWeighted(ov,0.22*appear,out,1-0.22*appear,0)
    ov=out.copy(); cv2.circle(ov,(x,y),r,(107,51,226),5,cv2.LINE_AA)
    out=cv2.addWeighted(ov,0.95*appear,out,1-0.95*appear,0)
    if t>0.45:
        k=min(1,(t-0.45)/0.7); rr=int(40+70*k); ov2=out.copy()
        cv2.circle(ov2,(x,y),rr,(107,51,226),6,cv2.LINE_AA)
        out=cv2.addWeighted(ov2,(1-k)*0.9,out,1-(1-k)*0.9,0)
    return out
def encode(name,frames_iter):
    tmp=D+name+'.tmp.mp4'
    p=subprocess.Popen(['ffmpeg','-y','-loglevel','error','-f','rawvideo','-pix_fmt','bgr24','-s',f'{W}x{H}','-r',str(FPS),'-i','-',
        '-c:v','libx264','-preset','veryfast','-crf','20','-pix_fmt','yuv420p','-r',str(FPS),tmp],stdin=subprocess.PIPE)
    for f in frames_iter: p.stdin.write(f.tobytes())
    p.stdin.close(); assert p.wait()==0; os.replace(tmp,D+name+'.mp4')
def fade_in(img,frames,n=10):
    base=np.array(BG.convert('RGB'))[:,:,::-1].copy()
    for i in range(frames):
        a=min(1,(i+1)/n); yield cv2.addWeighted(img,a,base,1-a,0) if a<1 else img
def scene_frames(card_img,items):
    yield from fade_in(card_img,int(1.8*FPS))
    prev=card_img; XF=int(0.4*FPS)
    for s in items:
        base=shot_frame(s); n=int(s['dur']*FPS); tp=tapmap(s['tap']) if s['tap'] else None
        tstart=s['dur']-1.25 if tp else None
        for i in range(n):
            t=i/FPS; f=base
            if tp: f=draw_tap(base,tp,t-tstart)
            if i<XF: a=(i+1)/XF; f=cv2.addWeighted(f,a,prev,1-a,0)
            yield f
        prev=f
TITLES={'1':('First-time setup','Answer 6 quick questions'),'2':('The Today screen','Your cycle at a glance'),'3':('Log your day','Flow, symptoms, mood & notes'),
        '4':('The Calendar','Periods, predictions & fertile days'),'5':('Insights','Your averages, health check & plan ahead'),'6':('Reminders','Get notified before your period'),'7':('Lock & backup','Keep your data private and safe'),'8':('Update the app','New version, checked and installed in-app')}
def main(only=None):
    scenes=[]
    for s in shots:
        k=s['scene'].split(' ·')[0]
        if not scenes or scenes[-1][0]!=k: scenes.append((k,[]))
        scenes[-1][1].append(s)
    if only in (None,'intro'):
        ci=card('How to use Sakhi','Your private period & cycle tracker',None)
        encode('00_intro',fade_in(ci,int(3.5*FPS),15))
    for k,items in scenes:
        if only not in (None,k): continue
        t,sub=TITLES[k]; encode(f'{int(k):02d}_scene',scene_frames(card(t,sub,big='Step '+k,bigsize=90),items))
    if only in (None,'outro'):
        co=card('You’re all set! 🌸'.replace(' 🌸',''),'Open Sakhi every day, log how you feel, and save a backup every month.\n'.strip()+'  Predictions are estimates – not birth control.',None)
        im=Image.fromarray(co[:,:,::-1]); d=ImageDraw.Draw(im); d.text((W/2,1560),'Made with ❤ by Anshuva'.replace('❤','love'),font=ImageFont.truetype(FS,40),fill=ROSE2,anchor='ma')
        co=np.array(im)[:,:,::-1].copy()
        encode('99_outro',fade_in(co,int(5*FPS),15))
if __name__=='__main__':
    if len(sys.argv)>1 and sys.argv[1]=='preview':
        for i in [0,13,16]:
            s=shots[i]; f=shot_frame(s)
            if s['tap']: f=draw_tap(f,tapmap(s['tap']),0.6)
            cv2.imwrite(f'/tmp/prev{i}.jpg',f)
        cv2.imwrite('/tmp/prevcard.jpg',card('Log your day','Flow, symptoms, mood & notes',big='Step 3',bigsize=90))
    else: main(sys.argv[1] if len(sys.argv)>1 else None)

import os as _os
ROOT=_os.path.dirname(_os.path.dirname(_os.path.abspath(__file__))).replace('\\','/')
for _d in ('shots','gshots','vshots3','vbuild'): _os.makedirs(ROOT+'/build/'+_d,exist_ok=True)
import cairocffi as cairo, math, os, sys
out = sys.argv[1]
def lotus(ctx, cx, cy, s, col):
    # petals: (angle deg, length, width)
    petals = [(-62,0.80,0.30),(62,0.80,0.30),(-32,0.95,0.34),(32,0.95,0.34),(0,1.05,0.38)]
    for ang,L,W in petals:
        ctx.save(); ctx.translate(cx, cy); ctx.rotate(math.radians(ang))
        ctx.move_to(0,0)
        ctx.curve_to(W*s, -0.35*L*s, W*s*0.55, -0.85*L*s, 0, -L*s)
        ctx.curve_to(-W*s*0.55, -0.85*L*s, -W*s, -0.35*L*s, 0, 0)
        ctx.close_path()
        ctx.set_source_rgba(*col); ctx.fill_preserve()
        ctx.set_source_rgba(0.76,0.09,0.36,0.35); ctx.set_line_width(s*0.025); ctx.stroke()
        ctx.restore()
    # water drop base / leaves
    ctx.set_source_rgba(*col)
    ctx.move_to(cx-0.75*s, cy+0.08*s)
    ctx.curve_to(cx-0.4*s, cy+0.35*s, cx+0.4*s, cy+0.35*s, cx+0.75*s, cy+0.08*s)
    ctx.curve_to(cx+0.4*s, cy+0.2*s, cx-0.4*s, cy+0.2*s, cx-0.75*s, cy+0.08*s)
    ctx.fill()
def bg(ctx, S, rounded):
    g = cairo.LinearGradient(0,0,S,S); g.add_color_stop_rgb(0, 0.95,0.33,0.52); g.add_color_stop_rgb(1, 0.70,0.07,0.33)
    if rounded:
        r=S*0.22; ctx.new_sub_path()
        ctx.arc(S-r,r,r,-math.pi/2,0); ctx.arc(S-r,S-r,r,0,math.pi/2); ctx.arc(r,S-r,r,math.pi/2,math.pi); ctx.arc(r,r,r,math.pi,1.5*math.pi); ctx.close_path()
    else: ctx.rectangle(0,0,S,S)
    ctx.set_source(g); ctx.fill()
def make(path, S, mode):
    surf = cairo.ImageSurface(cairo.FORMAT_ARGB32, S, S); ctx = cairo.Context(surf)
    if mode=='legacy':
        ctx.arc(S/2,S/2,S*0.48,0,2*math.pi); ctx.clip(); bg(ctx,S,False); lotus(ctx,S/2,S*0.62,S*0.36,(1,1,1,1))
    elif mode=='round':
        bg(ctx,S,True); lotus(ctx,S/2,S*0.62,S*0.36,(1,1,1,1))
    elif mode=='fg':   # adaptive foreground (108dp, safe zone 66dp)
        lotus(ctx,S/2,S*0.585,S*0.235,(1,1,1,1))
    elif mode=='bg':
        bg(ctx,S,False)
    elif mode=='stat':  # notification icon: white silhouette
        lotus(ctx,S/2,S*0.64,S*0.42,(1,1,1,1))
    surf.write_to_png(path)
res = out+'/res'
for d,px in [('mdpi',48),('hdpi',72),('xhdpi',96),('xxhdpi',144),('xxxhdpi',192)]:
    os.makedirs(f'{res}/mipmap-{d}',exist_ok=True)
    make(f'{res}/mipmap-{d}/ic_launcher.png',px,'legacy')
    make(f'{res}/mipmap-{d}/ic_launcher_fg.png',int(px*108/48),'fg')
    make(f'{res}/mipmap-{d}/ic_launcher_bg.png',int(px*108/48),'bg')
for d,px in [('mdpi',24),('hdpi',36),('xhdpi',48),('xxhdpi',72),('xxxhdpi',96)]:
    os.makedirs(f'{res}/drawable-{d}',exist_ok=True); make(f'{res}/drawable-{d}/ic_stat.png',px,'stat')
make(out+'/assets/icon.png',192,'round')
make(ROOT+'/build/preview_icon.png',512,'round')

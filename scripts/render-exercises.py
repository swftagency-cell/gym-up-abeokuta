"""Regenerate original clips with Python, Pillow, NumPy and ffmpeg on PATH."""
from PIL import Image,ImageDraw
from math import *
import numpy as np,subprocess,pathlib,concurrent.futures
dest=pathlib.Path(__file__).resolve().parents[1]/'chatgpt-ui'/'demos'
Y,X=np.mgrid[0:432,0:768]
C=247-12*((X-275)/500)**2-8*Y/432-np.where(Y>313,11-(Y-313)*.035,0)
base=Image.fromarray(np.stack([C,C-3,C-10],2).astype('uint8'))
ink='#222525'; hair='#231d1c'; skin='#904e35'; far='#683625'; top='#ff5722'
def add(a,x,y):return a[0]+x,a[1]+y
def blend(a,b,k):return tuple(x+(y-x)*k for x,y in zip(a,b))
def bend(a,b,r,side=1):
 x,y=b[0]-a[0],b[1]-a[1]; h=side*sqrt(max(0,r*r/(x*x+y*y+.00001)-.25))
 return add(blend(a,b,.5),y*h,-x*h)
def dot(a,r,c,h=None):
 x,y=a;y+=dy;h=h or r;d.ellipse((x-r,y-h,x+r,y+h),c)
def limb(a,b,r,s,c):
 t=atan2(b[1]-a[1],b[0]-a[0]);x,y=sin(t),-cos(t)
 d.polygon([add(p,x*w,y*w+dy) for p,w in [(a,r),(b,s),(b,-s),(a,-r)]],c)
 dot(a,r,c);dot(b,s,c)
def bench(x,y,w):
 for m in [x+12,x+w-12]:limb((m,y),(m,374),5,5,'#565754')
 d.rounded_rectangle((x,y+dy,x+w,y+dy+16),6,'#41413d')
def weight(a):
 x,y=a;limb((x-17,y),(x+17,y),3,3,'#8d8980')
 for i in [-16,16]:d.rounded_rectangle((x+i-5,y-11+dy,x+i+5,y+11+dy),3,ink)
def leg(h,k,f,back=False):
 col=far if back else skin;cloth=ink if back else '#363938'
 limb(h,k,18,10,col);limb(k,f,10,6,col);limb(blend(k,f,.29),f,12,5,col)
 limb(h,blend(h,k,.67),21,16,cloth)
 limb(blend(k,f,.75),f,8,8,'#faf7ed')
 x,y=f;limb((x-1,y+5),(x+22,y+10),10,5,'#fffefa')
 d.rounded_rectangle((x-10,y+13+dy,x+29,y+17+dy),2,ink)
 d.line((x-4,y+4+dy,x+7,y+7+dy),top,3)
def arm(s,e,w,b=False,wt=False):
 c=far if b else skin
 limb(s,e,11,8,c);limb(e,blend(e,w,.25),8,9,c);limb(blend(e,w,.25),w,9,5,c)
 limb(s,blend(s,e,.39),14,12,'#dc4819' if b else '#fb632c')
 dot(w,8,c)
 if wt:weight(w)
def face(s,angle=0,turn=1):
 a=add(s,28*sin(angle),-28*cos(angle));limb(s,a,10,9,skin)
 dot(a,16,skin,21);dot(add(a,turn*14,1),4,skin)
 dot(add(a,-turn*4,-10),17,hair,14);dot(add(a,-turn*10,-3),8,hair,12);dot(add(a,-turn*3,1),4,'#ae684c')
def frame(name,t):
 global d,dy
 dy=64 if name in ('step','press') else 0
 im=Image.new('RGB',(768,432+dy),'#f5f3ec')
 if dy:im.paste(base.crop((0,0,768,1)).resize((768,dy)))
 im.paste(base,(0,dy));d=ImageDraw.Draw(im)
 u=.5-.5*cos(t);v=sin(t);z=cos(t)
 dot((385,379),157,'#d4cec3',9);dot((383,378),100,'#c6bfb4',5)
 h=(378,206);s=(378,106);f=(395,360);g=(359,360);a=0;turn=1;front=False;wt=False
 hands=None;legs=None;arms=None;curve=0
 if name=='press':
  h=(384,206);s=(384,106);front=True;turn=0;wt=True
  legs=[];arms=[]
  for l in [-1,1]:
   legs.append((add(h,15*l,0),add(h,23*l,77),add(h,31*l,154)))
   o=add(s,28*l,0);e=add(o,44*l*(1-u),25-76*u);w=add(e,1,-52);arms.append((o,e,w))
 elif name=='lunge':
  f=(431,360);h=(413-45*u,206+75*u);g=(404-134*u,359-31*sin(pi*u)-11*u);s=add(h,8,-100)
  hands=add(s,33,16)
 elif name=='hinge':
  h=(376-56*u,206+17*u);a=1.24*u;s=add(h,102*sin(a),-102*cos(a));wt=True
  hands=add(s,10-9*u,106);f=(390,360);g=(381,360)
 elif name=='chair':
  bench(244,292,102);h=(385-68*u,206+67*u);s=add(h,42*u,-100+10*u);a=.4*u
  f=(396,360);g=(384,360);hands=add(s,99,10)
 elif name=='step':
  bench(389,303,144);f=(416,286);h=(351+64*u,206-77*u);s=add(h,23*(1-u),-99)
  g=(332+69*u,360-74*u-41*sin(pi*u));hands=add(s,31,16)
 elif name=='thrust':
  bench(126,289,159);s=(279,268);h=add(s,105*cos(.55*(1-u)),105*sin(.55*(1-u)))
  f=(459,360);g=(452,360);hands=add(h,-6,-13);a=.58
 elif name=='wall':
  d.rectangle((493,0,768,380),'#d7d3ca');d.rectangle((492,0,499,380),'#b6b3ac')
  a=.345+.22*u;f=(295,360);g=(285,360);h=add(f,155*sin(a),-155*cos(a));s=add(h,104*sin(a),-104*cos(a));hands=(485,s[1]-15)
 elif name in ['walk','run']:
  jog=name=='run';h=(380,212-(10 if jog else 6)*sin(t)**2);s=add(h,13 if jog else 5,-100)
  legs=[];arms=[]
  for l in [-1,1]:
   r=l*z;lift=max(0,-l*v)
   foot=(380+54*r-(32*lift if jog else 0),360-(64 if jog else 18)*lift-10*r*r)
   legs.append((h,bend(h,foot,78),foot))
   e=add(s,-35*r,52-10*r*r);arms.append((s,e,add(e,47 if jog else 12-24*r,-12-24*r if jog else 41+8*r)))
 elif name in ['bird','cat']:
  h=(323,278);s=(440,278);k=(323,359);f=(246,359);w=(439,370);a=1.19
  legs=[(h,k,f)]*2;arms=[(s,blend(s,w,.5),w)]*2
  if name=='bird':
   k2=add(h,-78*sin(u*pi/2),78*cos(u*pi/2));legs[0]=(h,k2,add(k2,-77,0))
   w2=add(s,96*sin(u*pi/2),92*cos(u*pi/2));arms[1]=(s,blend(s,w2,.5),w2)
  else:curve=24*z;a=1.22-.72*z
 elif name=='roll':
  front=True;turn=0;arms=[]
  for l in [-1,1]:
   o=add(s,l*(31+7*v),-16*u);arms.append((o,add(o,5*l,52),add(o,7*l,104)))
 elif name=='rotation':
  bench(307,290,154);h=(384,267);s=(384,166);front=True;turn=v;arms=[]
  legs=[(add(h,l*14,0),add(h,l*45,15),add(h,l*45,93)) for l in [-1,1]]
  for l in [-1,1]:
   o=add(s,l*(32-15*v*v),0);arms.append((o,add(o,34*v+l*10,45),add(s,36*v-l*17,14)))
 elif name=='hip':
  front=True;turn=0;h=(384+24*v,213+6*z);s=(384-10*v,115+6*z);arms=[]
  for l in [-1,1]:
   o=add(s,l*30,0);arms.append((o,add(o,26*l,43),add(h,l*23,-14)))
  f=(430,360);g=(337,360)
 elif name=='ankle':
  bench(231,291,136);h=(346,270);s=(346,168);hands=add(h,31,1)
  legs=[(h,(422,282),(420,360)),(h,(423,266),(492,295))]
 if name=='thrust':
  legs=[(h,bend(h,p,81,1),p) for p in [g,f]]
 if legs is None:legs=[(h,bend(h,p,78),p) for p in [g,f]]
 if arms is None:
  w=hands or add(s,8,104);arms=[(s,bend(s,w,54,-1),w)]*2
 if not front:arm(*arms[0],True,wt)
 leg(*legs[0],True)
 if name=='ankle':
  m,k,p=legs[1];limb(m,k,18,10,skin);limb(m,blend(m,k,.69),20,16,ink);limb(k,p,10,6,skin)
  r=add(p,22+7*z,-19+13*v);limb(p,r,10,8,'white');limb(add(p,9,6),add(r,8,5),2,2,ink)
 else:leg(*legs[1])
 mid=add(blend(h,s,.5),0,curve)
 limb(h,mid,27 if front else 19,21 if front else 17,top);limb(mid,s,21 if front else 17,33 if front else 22,top)
 face(s,a,turn)
 if front:arm(*arms[0],True,wt)
 arm(*arms[1],False,wt)
 if dy:
  edge=im.resize((668,432))
  im=Image.new('RGB',(768,432));im.paste(edge,(50,0))
  for x in [0,718]:im.paste(edge.crop((0,0,1,432)).resize((50,432)),(x,0))
 return im
def make(n):
 count=32 if n=='run' else 40 if n=='walk' else 96
 proc=subprocess.Popen(['ffmpeg','-v','error','-y','-f','rawvideo','-pix_fmt','rgb24','-s','768x432','-r','24','-i','-','-an','-c:v','libx264','-threads','2','-crf','18','-pix_fmt','yuv420p','-movflags','+faststart',str(dest/(n+'.mp4'))],stdin=subprocess.PIPE)
 for i in range(count):proc.stdin.write(frame(n,i*2*pi/count).tobytes())
 proc.stdin.close();assert proc.wait()==0
names='press lunge hinge chair step thrust wall walk run bird cat roll rotation hip ankle'.split()
if __name__=='__main__':
 with concurrent.futures.ProcessPoolExecutor(3) as pool:list(pool.map(make,names))
 for name in names:
  subprocess.run(['ffmpeg','-v','error','-y','-ss','0.9','-i',str(dest/(name+'.mp4')),'-frames:v','1','-vf','scale=512:288','-q:v','3',str(dest/(name+'.jpg'))],check=True)

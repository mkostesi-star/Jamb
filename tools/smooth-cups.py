# After tools/cut-cups.py: gives all six cups one shared, smoothed outline (majority of the six cut-outs). python3 tools/smooth-cups.py
import cv2,numpy as np
from PIL import Image
# all six cups are the same shape: align their masks, take the majority, smooth it, and use it for every cup
cups=[cv2.imread(f'/tmp/cups/{n}.png' if n!=1 else '/tmp/cups/1b.png',cv2.IMREAD_UNCHANGED) for n in range(1,7)]
H=max(c.shape[0] for c in cups);W=max(c.shape[1] for c in cups)
def pad(c):
    o=np.zeros((H+20,W+20,4),np.uint8);o[10:10+c.shape[0],10:10+c.shape[1]]=c;return o
cups=[pad(c) for c in cups]
ref=(cups[0][...,3]>128).astype(np.float32)
shifts=[]
for c in cups:
    m=(c[...,3]>128).astype(np.float32)
    best=(0,0,-1)
    for dy in range(-3,4):
        for dx in range(-3,4):
            s=(np.roll(np.roll(m,dy,0),dx,1)*ref).sum()
            if s>best[2]:best=(dx,dy,s)
    shifts.append(best[:2])
al=[np.roll(np.roll(c,dy,0),dx,1) for c,(dx,dy) in zip(cups,shifts)]
votes=sum((c[...,3]>128).astype(np.float32) for c in al)
m=(votes>=3).astype(np.uint8)*255
m=cv2.morphologyEx(m,cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(7,7)))
# smooth the outline: blur at 4x and threshold
big=cv2.resize(m,None,fx=4,fy=4,interpolation=cv2.INTER_LINEAR);big=cv2.GaussianBlur(big,(0,0),6);big=(big>127).astype(np.uint8)*255
# keep holes (handle loop): fill only small holes
inv=255-big;n,l,st,_=cv2.connectedComponentsWithStats(inv)
for i in range(1,n):
    x,y,w,h,a=st[i]
    if a<4*4*120 and x>0 and y>0: big[l==i]=255
alpha=cv2.resize(cv2.GaussianBlur(big,(0,0),2),(m.shape[1],m.shape[0]),interpolation=cv2.INTER_AREA)
for n,c in enumerate(al,1):
    rgb=c[...,:3].copy()
    # fill colour where the old cut had eaten in: take it from the cup with the most coverage (median of all six)
    stack=np.stack([x[...,:3] for x in al]);have=np.stack([x[...,3]>128 for x in al])
    hole=(c[...,3]<=128)&(alpha>0)
    if hole.any():
        med=np.zeros_like(rgb)
        for ch in range(3):
            v=np.where(have,stack[...,ch],np.nan).astype(float)
            mm=np.nanmedian(v,0);med[...,ch]=np.nan_to_num(mm).astype(np.uint8)
        rgb[hole]=med[hole]
    out=np.dstack([rgb,alpha]);img=Image.fromarray(cv2.cvtColor(out,cv2.COLOR_BGRA2RGBA))
    img=img.crop(Image.fromarray(alpha).getbbox());img.save(f'/tmp/cups/s{n}.png');img.save(f'/home/user/jamb/art/cup2/{n}.webp',quality=90)
o=Image.new('RGBA',(1300,220),(31,58,62,255));x=10
for n in range(1,7):
  c=Image.open(f'/tmp/cups/s{n}.png');o.alpha_composite(c,(x,10));x+=c.width+15
o.save('/tmp/shots/smooth.png');o.crop((0,0,640,220)).resize((1280,440)).save('/tmp/shots/smoothz.png')
print(shifts)

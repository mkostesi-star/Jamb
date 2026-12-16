# Cuts the six cup-dice out of a Gemini picture (one row on mid-grey). Usage: edit the source path and starts, then python3 tools/cut-cups.py
import cv2, numpy as np
from PIL import Image
img=cv2.imread('/mnt/user-data/uploads/2c2fb42b-image.jpg')
starts=[114,321,527,734,941,1148]
def gc(c):
    h,w=c.shape[:2];mask=np.zeros((h,w),np.uint8);bg=np.zeros((1,65));fg=np.zeros((1,65))
    cv2.grabCut(c,mask,(6,8,w-12,h-14),bg,fg,6,cv2.GC_INIT_WITH_RECT)
    m=np.where((mask==1)|(mask==3),255,0).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    cnt,lab,st,_=cv2.connectedComponentsWithStats(m)
    big=1+np.argmax(st[1:,cv2.CC_STAT_AREA]);return (lab==big)
crops=[img[285:480,x0-10:x0+195].copy() for x0 in starts]
bodies=[gc(c) for c in crops]
# cup 1 full (with handle), remove handle hole
c1=crops[0];m1=bodies[0].copy()
bx2=np.where(bodies[1].any(0))[0];bx1=np.where(m1.any(0))[0];right1=bx1.min()+(bx2.max()-bx2.min())
d1=np.abs(c1.astype(int)-np.array([155,154,150])).sum(2)
z=np.zeros_like(m1);z[:,right1-2:]=True;hm=(z&(d1<16)&m1).astype(np.uint8)
cn,lb,stt,_=cv2.connectedComponentsWithStats(hm)
for i in range(1,cn):
    if stt[i,cv2.CC_STAT_AREA]>60: m1[lb==i]=False
m1[118:,right1+4:]=False
m1=cv2.morphologyEx(m1.astype(np.uint8),cv2.MORPH_OPEN,np.ones((2,2),np.uint8))>0
def rgba(c,m):
    a=cv2.GaussianBlur(m.astype(np.uint8)*255,(3,3),0);r=cv2.cvtColor(c,cv2.COLOR_BGR2RGBA);r[...,3]=a;return Image.fromarray(r)
base=rgba(c1,m1)
by1=np.where(bodies[0].any(1))[0]
for n in range(1,7):
    if n==1: out=base.copy()
    else:
        b=bodies[n-1].copy();bx=np.where(b.any(0))[0];by=np.where(b.any(1))[0]
        b[:,bx.max()-1:]=b[:,bx.max()-1:]  # body only (grabcut dropped handle)
        dx=bx.min()-bx1.min();dy=by.min()-by1.min()
        body=rgba(crops[n-1],b)
        out=Image.new('RGBA',base.size,(0,0,0,0))
        # handle from cup 1: keep only columns right of body
        hb=base.copy();ha=np.array(hb);ha[:,:right1,3]=0;hb=Image.fromarray(ha)
        out.alpha_composite(hb,(0,0))
        sh=Image.new('RGBA',base.size,(0,0,0,0));sh.alpha_composite(body,(0,0))
        out.alpha_composite(sh.transform(base.size,Image.AFFINE,(1,0,dx,0,1,dy)),(0,0))
    bb=out.getbbox();out=out.crop(bb);out.save(f'/tmp/cups/{n}.png');print(n,out.size)

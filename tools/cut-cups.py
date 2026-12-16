# Cuts the six cup-dice out of a Gemini picture (one row on mid-grey). Usage: python3 tools/cut-cups.py <picture>; writes /tmp/cups and /tmp/newcup
import cv2, numpy as np, sys
from PIL import Image
src=sys.argv[1];img=cv2.imread(src)
starts=[114,321,527,734,941,1148]
bgc=img[40:80,40:80].reshape(-1,3).mean(0)
for n,x0 in enumerate(starts,1):
    c=img[285:480,x0-10:x0+195].copy();h,w=c.shape[:2]
    mask=np.zeros((h,w),np.uint8);bg=np.zeros((1,65));fg=np.zeros((1,65))
    cv2.grabCut(c,mask,(6,8,w-12,h-14),bg,fg,6,cv2.GC_INIT_WITH_RECT)
    m=np.where((mask==1)|(mask==3),255,0).astype(np.uint8)
    m=cv2.morphologyEx(m,cv2.MORPH_OPEN,np.ones((3,3),np.uint8))
    cnt,lab,st,_=cv2.connectedComponentsWithStats(m)
    keep=[i for i in range(1,cnt) if st[i,cv2.CC_STAT_AREA]>150];m=np.isin(lab,keep)
    xs=np.where(m.any(0))[0];right=xs.min()+int(0.74*(xs.max()-xs.min()))
    d=np.abs(c.astype(int)-bgc).sum(2)
    z=np.zeros_like(m);z[:,right:]=True
    hm=(z&(d<34)&m).astype(np.uint8);cn,lb,stt,_=cv2.connectedComponentsWithStats(hm)
    for i in range(1,cn):
        if stt[i,cv2.CC_STAT_AREA]>60:m[lb==i]=False
    m=cv2.medianBlur(m.astype(np.uint8)*255,7)//255
    a=cv2.GaussianBlur(m*255,(3,3),0);r=cv2.cvtColor(c,cv2.COLOR_BGR2RGBA);r[...,3]=a
    out=Image.fromarray(r);out=out.crop(out.getbbox());out.save(f'/tmp/cups/{n}.png');out.save(f'/tmp/newcup/{n}.webp',quality=90);print(n,out.size)

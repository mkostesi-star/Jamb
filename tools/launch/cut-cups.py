"""Cuts the six high-resolution cups (tools/launch/cups) from art/source/pipandcup-icon-gemini.jpg."""
import cv2,numpy as np
A='/home/user/Jamb/art/'
src=cv2.imread(A+'source/pipandcup-icon-gemini.jpg');S=2.9;X,Y=292,278;W,H=int(192*S),int(169*S)
one=cv2.imread(A+'cup/1.webp',cv2.IMREAD_UNCHANGED)
crop=src[Y:Y+H,X:X+W].copy()
al=cv2.resize(one[...,3],(W,H),interpolation=cv2.INTER_CUBIC).astype(np.float32)
al=cv2.GaussianBlur(al,(0,0),3.2);al=np.clip((al-140)/40,0,1)          # smooth, a hair inside the edge
# remove leftover background red at the rim: pull towards inpainted neighbours
hsv=cv2.cvtColor(crop,cv2.COLOR_BGR2HSV);red=((hsv[...,1]>150)&((hsv[...,0]<8)|(hsv[...,0]>172))).astype(np.uint8)
pc=(505-X,567-Y);pr=44
yy,xx=np.mgrid[:H,:W];pipm=((xx-pc[0])**2+(yy-pc[1])**2<(pr+9)**2)
rim=cv2.dilate(red,np.ones((5,5)))&(~pipm).astype(np.uint8)
clean=cv2.inpaint(crop,(rim*255).astype(np.uint8),5,cv2.INPAINT_TELEA)
# take the pip away: patch from just above, blended
def noPip(im):
    out=im.astype(np.float32);R=pr+16
    x,y=pc;d=np.sqrt((xx-x)**2+(yy-y)**2);m=np.clip((R-d)/12,0,1)[...,None]
    sh=np.roll(im,(-118),axis=0).astype(np.float32);up=np.roll(im,118,axis=0).astype(np.float32)
    ref=(cv2.GaussianBlur(sh,(0,0),1)+up)/2
    # match mean colour of the ring around the pip
    ring=(d>R)&(d<R+10);ref+=im[ring].mean(0)-ref[ring].mean(0)
    return out*(1-m)+ref*m
blank=noPip(clean)
patch=crop[pc[1]-60:pc[1]+60,pc[0]-60:pc[0]+60].astype(np.float32)
def pip(base,cx,cy,r,dark):
    p=patch.copy()
    if dark:
        g=cv2.cvtColor(p.astype(np.uint8),cv2.COLOR_BGR2HSV)[...,2:3].astype(np.float32)
        y,x=np.mgrid[:120,:120];ins=np.clip((43-np.sqrt((x-60)**2+(y-60)**2))/3,0,1)[...,None]
        t=(g-g[40:80,40:80].mean())/60
        ink=np.array([26,24,34],np.float32)*(1+t*.9);p=p*(1-ins)+np.clip(ink,8,90)*ins
    k=r/42;n=int(120*k);p=cv2.resize(p,(n,n),interpolation=cv2.INTER_AREA)
    y,x=np.mgrid[:n,:n];a=np.clip((r*1.1-np.sqrt((x-n/2)**2+(y-n/2)**2))/ (r*.1),0,1)[...,None]
    x0,y0=int(cx-n/2),int(cy-n/2);base[y0:y0+n,x0:x0+n]=base[y0:y0+n,x0:x0+n]*(1-a)+p*a
for n in range(1,7):
    b=blank.copy()
    if n==1:pip(b,pc[0],pc[1],58,False)
    else:
        c=cv2.imread(A+f'cup/{n}.webp',cv2.IMREAD_UNCHANGED)
        dk=((c[...,:3].max(2)<75)&(c[...,3]>200)).astype(np.uint8);dk[:46]=0
        k,_,st,ce=cv2.connectedComponentsWithStats(dk)
        ps=[(ce[i],st[i]) for i in range(1,k) if st[i][4]>90];print(n,len(ps))
        for q,s in ps:pip(b,q[0]*S,q[1]*S,(s[2]+s[3])/4*S*1.02,True)
    cv2.imwrite(f'cups/{n}.png',np.dstack([np.clip(b,0,255),al*255]).astype(np.uint8))

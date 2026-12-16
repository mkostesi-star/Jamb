# Makes art/cup2/spin.webp: 12 frames of a cup-die turning around itself (pips remapped on a cylinder, the handle orbiting), from /tmp/cups/s5.png (tools/smooth-cups.py)
import numpy as np,cv2,math
from PIL import Image
im=cv2.imread('/tmp/cups/s5.png',cv2.IMREAD_UNCHANGED).astype(np.float32);h,w=im.shape[:2];a=im[...,3]
xl=np.full(h,-1);
for y in range(h):
    xs=np.where(a[y]>20)[0]
    if len(xs):xl[y]=xs.min()
c0=72.0
rr=np.where(xl>=0,c0-xl,0).astype(np.float32)
X=np.arange(w)[None,:].repeat(h,0).astype(np.float32);Y=np.arange(h)[:,None].repeat(w,1)
inbody=(xl[:,None]>=0)&(X>=xl[:,None])&(X<=2*c0-xl[:,None])
body=im.copy();body[~inbody]=0
handle=im.copy();handle[...,3]*=((X>2*c0-xl[:,None]+1)&(xl[:,None]>=0)).astype(np.float32)
# pips: dark pixels low in the body
v=im[...,:3].max(2);pip=((v<95)&(a>250)&(X>xl[:,None]+6)&(X<2*c0-xl[:,None]-6)&(Y>72)).astype(np.uint8)*255
pipd=cv2.dilate(pip,np.ones((5,5),np.uint8))
blank=cv2.inpaint(im[...,:3].astype(np.uint8),pipd,7,cv2.INPAINT_TELEA).astype(np.float32)
pipA=cv2.GaussianBlur(cv2.dilate(pip,np.ones((3,3),np.uint8)).astype(np.float32),(3,3),0)/255
src=im[...,:3]
PAD=46;FW=w+PAD;N=12;SUB=3
def frame(th):
    out=np.zeros((h,FW,4),np.float32)
    # handle: angle alpha from front (0) ; rest at +90deg
    al=math.radians(90)+th;s=math.sin(al);behind=math.cos(al)<0
    cnt=(handle[...,3]>60).sum(0);hx=np.where(cnt>3)[0];hx0=int(hx.min());hw=int(hx.max())-hx0+1
    hcrop=handle[:,hx0:hx0+hw]
    sw=max(1,int(round(abs(s)*hw)))
    hs=cv2.resize(hcrop,(sw,h),interpolation=cv2.INTER_AREA)
    if s<0:hs=hs[:,::-1]
    dy=int(round(6*math.cos(al)))
    rH=c0-xl[75] if xl[75]>=0 else 68
    ex=c0+rH*s+PAD
    x0=int(round(ex)) if s>=0 else int(round(ex))-sw
    def put(img):
        for ch in range(4):pass
        ys=slice(max(0,dy),h+min(0,dy));ysrc=slice(max(0,-dy),h-max(0,dy))
        xa=max(0,x0);xb=min(FW,x0+sw)
        if xb<=xa:return
        part=img[ysrc,xa-x0:xb-x0]
        A=part[...,3:4]/255;dst=out[ys,xa:xb]
        dst[...,:3]=dst[...,:3]*(1-A)+part[...,:3]*A;dst[...,3:4]=dst[...,3:4]*(1-A)+part[...,3:4]
    if behind:put(hs)
    # body: blank cup + pips remapped on the cylinder
    phi=np.arcsin(np.clip((X-c0)/np.maximum(rr[:,None],1),-1,1));u=phi-th
    sx=c0+rr[:,None]*np.sin(u);vis=(np.cos(u)>0)&inbody
    pa=cv2.remap(pipA,sx.astype(np.float32),Y.astype(np.float32),cv2.INTER_LINEAR)*vis
    pc=cv2.remap(src,sx.astype(np.float32),Y.astype(np.float32),cv2.INTER_LINEAR)
    # pips get narrower near the edges: cos(phi) foreshortening is in the remap already
    col=blank*(1-pa[...,None])+pc*pa[...,None]
    B=np.dstack([col,body[...,3]])
    A=B[...,3:4]/255;dst=out[:,PAD:PAD+w]
    dst[...,:3]=dst[...,:3]*(1-A)+B[...,:3]*A;dst[...,3:4]=dst[...,3:4]*(1-A)+B[...,3:4]
    if not behind:put(hs)
    return out
frames=[]
for i in range(N):
    acc=np.zeros((h,FW,4),np.float32)
    for k in range(SUB):
        f=frame(2*math.pi*(i+k/SUB)/N)
        acc[...,:3]+=f[...,:3]*f[...,3:4];acc[...,3]+=f[...,3]
    al=acc[...,3:4];rgb=np.where(al>0,acc[...,:3]/np.maximum(al,1e-3),0)
    frames.append(np.dstack([rgb,acc[...,3]/SUB]).clip(0,255).astype(np.uint8))
strip=np.concatenate(frames,1)
Image.fromarray(cv2.cvtColor(strip,cv2.COLOR_BGRA2RGBA)).save('/home/user/jamb/art/cup2/spin.webp',quality=88)
o=Image.new('RGBA',(FW*6,h*2),(31,58,62,255))
for i,f in enumerate(frames):o.alpha_composite(Image.fromarray(cv2.cvtColor(f,cv2.COLOR_BGRA2RGBA)),((i%6)*FW,(i//6)*h))
o.save('/tmp/shots/spinframes.png');print(strip.shape)

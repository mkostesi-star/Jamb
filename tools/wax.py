import numpy as np, math
from PIL import Image, ImageFilter
S=384; c=S/2
y,x=np.mgrid[0:S,0:S].astype(np.float32); dx=x-c; dy=y-c
r=np.hypot(dx,dy); a=np.arctan2(dy,dx)
rng=np.random.default_rng(7)
R0=S*0.40
edge=R0*(1+0.035*np.sin(3*a+1.1)+0.025*np.sin(5*a+2.3)+0.018*np.sin(9*a+.4)+0.01*np.sin(17*a+1.7))
# a few blobs of spread wax
for ang,ext,w in [(0.6,0.10,0.35),(2.4,0.07,0.28),(4.1,0.12,0.30),(5.3,0.06,0.25)]:
    d=np.angle(np.exp(1j*(a-ang)));edge+=R0*ext*np.exp(-(d/w)**2)
blob=(r<edge).astype(np.float32)
# height: soft dome of the spread wax, a raised rim and a sunk flat centre where the seal pressed
h=np.clip((edge-r)/(R0*0.18),0,1)**0.6*1.0
Ri=R0*0.74
rim=np.exp(-((r-Ri*1.04)/(R0*0.06))**2)*0.55
centre=np.where(r<Ri,-0.35,0.0)
h=h+rim*blob+centre*blob
h=np.array(Image.fromarray((np.clip(h+0.5,0,2)*120).astype(np.uint8)).filter(ImageFilter.GaussianBlur(2.2)),np.float32)/120
# small surface noise
n=np.array(Image.fromarray((rng.random((S//6,S//6))*255).astype(np.uint8)).resize((S,S),Image.BICUBIC),np.float32)/255
h=h+0.025*n
gy,gx=np.gradient(h)
k=14.0;nx=-gx*k;ny=-gy*k;nz=np.ones_like(h);L=np.sqrt(nx*nx+ny*ny+nz*nz);nx/=L;ny/=L;nz/=L
lx,ly,lz=-0.5,-0.6,0.62;ll=math.sqrt(lx*lx+ly*ly+lz*lz);lx/=ll;ly/=ll;lz/=ll
dif=np.clip(nx*lx+ny*ly+nz*lz,0,1)
hx,hy,hz=lx,ly,lz+1;hl=math.sqrt(hx*hx+hy*hy+hz*hz)
spec=np.clip((nx*hx+ny*hy+nz*hz)/hl,0,1)**40
base=np.array([176,34,30],np.float32)
col=base[None,None,:]*(0.42+0.75*dif[...,None])+255*0.55*spec[...,None]*np.array([1,.85,.8])
# the pressed centre is a touch darker and flatter
col*=np.where(r<Ri,1.10,1.0)[...,None]
col=np.clip(col,0,255)
al=np.array(Image.fromarray((blob*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0)))
im=Image.fromarray(np.dstack([col.astype(np.uint8),al]),'RGBA').resize((192,192),Image.LANCZOS)
im.save('wax.webp',quality=88);im.save('wax.png')
print(Ri/S)

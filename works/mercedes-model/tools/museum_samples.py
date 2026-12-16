"""Build walkable samples from the verified world-coordinate triangle export of scene 01."""
from pathlib import Path
import json
import numpy as np
import manifold3d as md
from skimage.draw import polygon

root = Path(__file__).resolve().parents[3]
src = root/'outputs/mbm-ref/blender/master/Geometry'
model = np.load(src/'five-final.npz')
info = json.loads((src/'five-final.json').read_text())
# The E1 entrance glazing is fused to the floor in the master. Remove only
# the curved screen between its returns in the web copy (PDF 35, 44, 47, 501).
# Work in native Blender coordinates and use the exact single-precision deck Z.
lobby = md.Manifold(md.Mesh64(model['v1'], model['f1']))
deck = float(np.float32(5.62))
screen = md.Manifold.cube((13, 17.64, 6)).translate((-35, 5.94, deck))
opened = lobby - screen
assert opened.status() == md.Error.NoError and 22 < lobby.volume() - opened.volume() < 22.3
assert len(opened.decompose()) == len(lobby.decompose())
shell = opened.to_mesh64()
np.savez(src/'web-lobby.npz', v=shell.vert_properties, f=shell.tri_verts,
         source=model['v1'], triangles=model['f1'])
joints = np.load(src/'web-joints.npz')
step=.16
samples=[]
for name,desc in info.items():
    i=int(name)
    if i in [0,88,89,90,91,92]: continue
    mesh = joints if 'v'+name in joints else model
    v=mesh['v'+name]
    tri=v[mesh['f'+name]]
    if i == 1:
        tri = shell.vert_properties[shell.tri_verts]
    n=np.cross(tri[:,1]-tri[:,0],tri[:,2]-tri[:,0])
    for t,d in zip(tri,n):
        if abs(d[2])<1e-7:continue
        grid=t[:,:2]/step+320
        if np.any(np.ceil(grid.min(0)) > np.floor(grid.max(0))):continue
        x,y=polygon(*grid.T)
        if not len(x):continue
        h=t[0,2]-((x-320-t[0,0]/step)*d[0]+(y-320-t[0,1]/step)*d[1])*step/d[2]
        samples.append(np.column_stack([x*640+y,h,np.full(len(x),i),np.full(len(x),d[2]/np.linalg.norm(d))]))
s=np.concatenate(samples)
s=s[np.lexsort((s[:,1],s[:,0]))]
# At coincident faces retain the top hit. Reject low overheads and surfaces above wall returns.
keep=(s[:,3]>.80)&(s[:,1]>4)&(s[:,1]<42)&~np.isin(s[:,2],[7,8,11,13,21,23,29,31,40,42,51,53,63,65,73,75,76,77,78,79,80,83,84,93,94])
for k in range(1,8):
    dz=s[k:,1]-s[:-k,1]
    keep[:-k]&=(s[k:,0]!=s[:-k,0]) | (dz>1.95) | ((dz<.003)&(s[k:,3]<=.80))
s=s[keep]
p=np.column_stack([((s[:,0]//640)-320)*step,((s[:,0]%640)-320)*step,s[:,1:3]])
np.save(src/'nav.npy',p)
print('walk samples',len(p))

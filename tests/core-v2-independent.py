"""Independent matrix assembly and SciPy solve of the same shell idealisation.
Run from repository root with numpy, scipy and node on PATH. No saved inputs.
Only coordinates, connectivity, parameters and comparison outputs cross over.
"""
import json, subprocess
import numpy as np
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import spsolve

source = """
import {analyse,referenceModel} from './works/core-v2/study.mjs';
const [P,box]=JSON.parse(process.argv[1]);
const m=referenceModel({H:3.55,t:.5,w:.43,P,ecc:.25,beta:.65},true,box);
const {g,u,reaction}=analyse(m,1.5,'service');
console.log(JSON.stringify({g,u:[...u],reaction:[...reaction]}))
"""

def check(P,box):
    data=json.loads(subprocess.check_output(['node','--input-type=module','-e',source,json.dumps([P,box])]))
    g=data['g']
    xyz=np.array(g['points'])
    ndof=xyz.size*2
    F=np.zeros(ndof)
    I,J,V=[],[],[]
    nu=.2
    E=1e7*38**(1/3)
    D=E/(1-nu**2)*np.array([[1,nu,0],[nu,1,0],[0,0,(1-nu)/2]])
    # Evaluate all 18 basis displacements in a local frame. Recover
    # slopes by fitting a full polynomial to six edge/vertex samples.
    eye=np.eye(18).reshape(3,6,18)
    for el in g['elements']:
        ids=np.array(el['ids'])
        dof=(6*ids[:,None]+np.arange(6)).ravel()
        p=xyz[ids]
        t=.5 if el['slab'] else .43
        a,b=p[1:]-p[0]
        n=np.cross(a,b)
        A=np.linalg.norm(n)/2
        n/=2*A
        # Use a different local axis from JS to test orientation invariance.
        x=b/np.linalg.norm(b)
        y=np.cross(n,x)
        R=np.array([x,y,n])
        q=(p-p[0])@R[:2].T
        U=R@eye[:,:3]
        T=R@eye[:,3:]
        deriv=np.linalg.inv(np.column_stack((np.ones(3),q)))[1:]
        dx,dy=deriv@U[:,0]
        ex,ey=deriv@U[:,1]
        B=np.array([dx,ey,dy+ex])
        K=t*B.T@D@B
        spin=T[:,2]-(ex-dy)/2
        K+=1e-5*E*t/3*spin.T@spin
        slopes=np.stack((-T[:,1],T[:,0]),axis=1)
        samples=list(slopes)
        pts=list(q)
        for i,j in [(1,2),(2,0),(0,1)]:
            d=q[j]-q[i]
            L=np.linalg.norm(d)
            tangent=d/L
            normal=np.array([-tangent[1],tangent[0]])
            mean=(slopes[i]+slopes[j])/2
            ds=1.5*(U[j,2]-U[i,2])/L-.5*tangent@mean
            samples.append(np.outer(tangent,ds)+np.outer(normal,normal@mean))
            pts.append((q[i]+q[j])/2)
        X,Y=np.array(pts).T
        coeff=np.linalg.solve(np.array([np.ones(6),X,Y,X**2,Y**2,X*Y]).T,np.array(samples).reshape(6,-1))
        M=np.zeros_like(B)
        for X,Y in pts[3:]:
            gx,gy=-(np.array([[0,1,0,2*X,0,Y],[0,0,1,0,2*Y,X]])@coeff).reshape(2,2,18)
            C=np.array([gx[0],gy[1],gx[1]+gy[0]])
            K+=(.65 if el['slab'] else 1)*t**3/36*C.T@D@C
            M+=C/3
        if el['slab'] and el['floor']>0:
            F[dof]-=A*P*np.array([x[0]**2,y[0]**2,x[0]*y[0]])@(B+.125*n[1]*M)
        F[6*ids+1]-=A*(25*t+(3.5 if el['slab'] else 0))/3
        I.append(np.repeat(dof,18)); J.append(np.tile(dof,18)); V.append((A*K).ravel())
    K=coo_matrix((np.concatenate(V),(np.concatenate(I),np.concatenate(J))),shape=(ndof,ndof)).tocsc()
    fixed=(np.flatnonzero(xyz[:,1]==0)[:,None]*6+np.arange(6)).ravel()
    free=np.setdiff1d(np.arange(ndof),fixed)
    u=np.zeros(ndof)
    u[free]=spsolve(K[free,:][:,free],F[free])
    R=(K@u-F)[fixed].reshape(-1,6).sum(axis=0)
    err=np.linalg.norm(u.reshape(-1,6)[:,:3]-np.array(data['u']).reshape(-1,6)[:,:3])/np.linalg.norm(u.reshape(-1,6)[:,:3])
    diff=abs(R[1]-data['reaction'][1])/abs(R[1])
    print('P',P,'box',box,'translation relative L2',err,'vertical reaction relative error',diff)
    assert err<1e-5 and diff<1e-5

for case in [(0,False),(400,True)]:
    check(*case)

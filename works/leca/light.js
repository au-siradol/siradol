// Parallel light from the seaward southwest. Project onto horizontal ground.
// A single depth field serves both the GLSL and software renderers.
function studyLight(T,root,prior){
 const N=2048,S=10,dx=.57,dz=.78;
 const map=(prior?.map??new Float32Array(N*N)).fill(-8);
 root.updateMatrixWorld(true);
 root.traverse(o=>{
  if(!o.isMesh||o.parent.name==='Sea')return;
  // Batches are already in world units with translation-only parents.
  const v=o.geometry.attributes.position.array,off=o.matrixWorld.elements;
  for(let i=0;i<v.length;i+=9){
   const z=v[i+1]+off[13],c=v[i+4]+off[13],h=v[i+7]+off[13];
   const x=(v[i]+off[12]-dx*z)*S+N/2,y=(v[i+2]+off[14]-dz*z)*S+N/2;
   const a=(v[i+3]+off[12]-dx*c)*S+N/2,b=(v[i+5]+off[14]-dz*c)*S+N/2;
   const u=(v[i+6]+off[12]-dx*h)*S+N/2,w=(v[i+8]+off[14]-dz*h)*S+N/2;
   const D=(b-w)*(x-u)+(u-a)*(y-w);
   if(Math.abs(D)<1e-7)continue;
   const l=Math.max(0,Math.ceil(Math.min(x,a,u))),r=Math.min(N-1,Math.floor(Math.max(x,a,u)));
   const t=Math.max(0,Math.ceil(Math.min(y,b,w))),e=Math.min(N-1,Math.floor(Math.max(y,b,w)));
   for(let Y=t;Y<=e;Y++)for(let X=l;X<=r;X++){
    const m=((b-w)*(X-u)+(u-a)*(Y-w))/D,n=((w-y)*(X-u)+(x-u)*(Y-w))/D;
    if(m>=0&&n>=0&&m+n<=1)map[Y*N+X]=Math.max(map[Y*N+X],h+(z-h)*m+(c-h)*n)
   }
  }
 });
 const bytes=prior?.tex.image.data??new Uint8Array(map.length);
 for(let i=0;i<map.length;i++)bytes[i]=Math.round((map[i]+8)*20);
 const tex=prior?.tex??new T.DataTexture(bytes,N,N,T.RedFormat);
 tex.image.data=bytes;tex.needsUpdate=true;
 const enabled=prior?.enabled??{value:1};
 for(const group of root.children)for(const m of group.children)if(m.isMesh&&m.material.vertexColors){
  m.material.onBeforeCompile=shader=>{
   shader.uniforms.solarDepth={value:tex};shader.uniforms.sunOn=enabled;
   shader.vertexShader='varying float sunWeight; varying vec3 sitePoint;\n'+shader.vertexShader.replace('#include <begin_vertex>','#include <begin_vertex>\nsitePoint=(modelMatrix*vec4(position,1.)).xyz;\nsunWeight=1.;\n#ifdef USE_COLOR\nsunWeight=smoothstep(.81,.90,color.r);\n#endif\n');
   shader.fragmentShader='varying float sunWeight; varying vec3 sitePoint; uniform sampler2D solarDepth; uniform float sunOn;\n'+shader.fragmentShader.replace('#include <opaque_fragment>',`
    vec2 uvSun=(sitePoint.xz-vec2(.57,.78)*sitePoint.y)*10./2048.+.50024414;
    float block=0.;
    for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++){
     float zSun=texture2D(solarDepth,uvSun+vec2(float(i),float(j))/2048.).r*12.75-8.;
     block+=step(sitePoint.y+.58,zSun);
    }
    outgoingLight*=1.-sunWeight*sunOn*block*.032;
    #include <opaque_fragment>`);
  }
 }
 return {tex,map,enabled,shade(p){
  const x=Math.round((p.x-dx*p.y)*S+N/2),y=Math.round((p.z-dz*p.y)*S+N/2);
  if(x<1||x>=N-1||y<1||y>=N-1)return 1;
  let n=0;
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(map[(y+j)*N+x+i]>p.y+.58)n++;
  return 1-n*.032
 }}
}

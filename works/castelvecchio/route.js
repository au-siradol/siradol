// One polyline drives the drawing, camera travel and station positions.
// Heights are metres relative to the court, lift is the storey in Exploded.
function createPromenade(P){
 const path=[],stops=[];
 function vertex(x,z,y,lift){
  const p=P(x,y,z),prev=path.at(-1);
  const node={p,lift,d:prev?prev.d+prev.p.distanceTo(p):0};
  path.push(node);return node;
 }
 function stop(name,x,z,y,lift,u,v,h){
  const node=vertex(x,z,y,lift);
  stops.push({...node,name,target:P(u,h,v),index:path.length-1});
 }
 const ground=(x,z)=>vertex(x,z,.14,0);
 stop('Castle gate',791,465,-.1,0,777,389,4);
 vertex(786,439,-.10,0);ground(785,434);ground(784,429);
 stop('Cortile d’Armi',779,408,.14,0,712,303,6);
 ground(826,395);
 stop('Water court',827,370,.14,0,841,342,1.1);
 stop('Sacello',828,331,.14,0,808,313,2.3);
 ground(828,310);
 ground(842,310);
 vertex(842,305.55,.14,0);vertex(842,304,.085,0);stop('Museum entrance',842,296,.085,0,855,268,2.6);vertex(842,284.4,.085,0);
 stop('Sculpture gallery',811,284.4,.085,0,808.5,312,1.83);
 stop('Enfilade',732,284.4,.085,0,633,284.4,1.7);
 stop('Last arch',648,284.4,.085,0,627,284,2.5);
 vertex(633,287,.09,0);vertex(629,287,.09,0);
 stop('Cangrande from below',629.75,281.98,.09,0,622,293.6,6.86);
 vertex(613,283,.09,0);
 stop('Porta del Morbio',609,285,.09,0,588,285,5.1);
 vertex(607,285,.09,0);vertex(579.97,285,4.45,1);
 stop('Reggia court',569,285,4.45,1,561,256,6.55);
 vertex(566,278,4.45,1);vertex(566,256,4.45,1);
 stop('Mastio',556,255,4.45,1,497,253,6);
 vertex(509.95,253,4.45,1);vertex(495,254,4.45,1);vertex(495,280,4.45,1);
 stop('Reggia I',493,280,4.45,1,413,280,6);
 vertex(418,280,4.45,1);vertex(418,248,4.45,1);
 stop('Palace stair',458,256,4.45,1,497,257,10);
 vertex(471,257,4.45,1);vertex(499,257,9.08,2);
 vertex(503,257,9.08,2);vertex(503,262,9.08,2);vertex(495,262,9.08,2);vertex(495,269,9.08,2);vertex(495,280,9.08,2);
 stop('Reggia II · Through the rooms',460,280,9.08,2,435,285,10.64);
 vertex(418,280,9.08,2);vertex(418,249,9.08,2);
 stop('Upper return',437,247,9.08,2,504,249,10.68);
 vertex(466,248,9.08,2);vertex(504,249,9.08,2);vertex(504,254,9.08,2);
 stop('Covered bridge',513,253.2,9.08,2,553,255,10.7);
 vertex(555,255,9.08,2);vertex(557,245,9.08,2);
 vertex(563,245,9.08,2);vertex(579,245,5.95,1);vertex(581,245,5.95,1);
 vertex(581,260,5.95,1);vertex(599,260,5.95,1);
 stop('Return to Cangrande',606,262,5.95,1,622,294,6.2);
 vertex(613,264,5.95,1);
 stop('Alongside the rider',629,280,5.95,1,622,294,6.2);
 vertex(631,282,5.95,1);vertex(640,282,5.95,1);vertex(640,271,5.95,1);
 stop('Painting gallery',646,271.35,5.95,1,789,272.35,7.55);
 vertex(694,271,5.95,1);vertex(717,271.45,5.95,1);
 stop('Painting bay',724,279,5.95,1,749,293,7.65);
 vertex(738,277,5.95,1);vertex(746,271.8,5.95,1);
 vertex(789,272.4,5.95,1);vertex(829,272,5.95,1);
 stop('Exit stair',837,267.65,5.95,1,858,267.5,3.9);
 vertex(841,267.5,5.95,1);vertex(860,267.5,3.02,.5);vertex(862.55,267.5,3.02,.5);
 vertex(862.55,270.5,3.02,.5);vertex(862.55,290,.085,0);vertex(862.55,297.25,.085,0);
 vertex(848,297.25,.085,0);
 vertex(848,304,.085,0);vertex(848,305.55,.14,0);vertex(848,310,.14,0);ground(828,310);
 stop('Courtyard revisited',828,323,.14,0,617,300,5);
 // Ease horizontal corners within the available landing. Keep each stair straight.
 const raw=path.splice(0),byIndex=new Map(stops.map(s=>[s.index,s]));
 raw.forEach(({p,lift},i)=>{
  const a=raw[i-1]?.p,b=raw[i+1]?.p,stop=byIndex.get(i);
  function append(q){
   const last=path.at(-1);
   path.push({p:q,lift,d:last?last.d+last.p.distanceTo(q):0});
  }
  if(a&&b&&a.y===p.y&&b.y===p.y&&p.clone().sub(a).normalize().dot(b.clone().sub(p).normalize())<.999){
   const r=Math.min(1.55,a.distanceTo(p)*.44,b.distanceTo(p)*.44);
   const u=p.clone().lerp(a,r/a.distanceTo(p)),v=p.clone().lerp(b,r/b.distanceTo(p));
   for(let j=0;j<=12;j++){
    const t=j/12;
    append(u.clone().lerp(p,t).lerp(p.clone().lerp(v,t),t));
    if(stop&&j===6)Object.assign(stop,path.at(-1),{index:path.length-1});
   }
  }else{
   append(p);
   if(stop)Object.assign(stop,path.at(-1),{index:path.length-1});
  }
 });
 return {path,stops};
}
if(typeof module!=='undefined')module.exports=createPromenade;

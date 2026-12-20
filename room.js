// Fetches a room, unpacks it beside the game and hands it over sheet by sheet, laid out the way
// the engine keeps its surfaces. The counterpart of sew/pack.py.
(() => {
'use strict';
function unpack(buffer){
  const size=new DataView(buffer).getUint32(0,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buffer,4,size))),base=4+size,at={};
  for(const k in head.at)at[k]=new Uint8Array(buffer,base+head.at[k][0],head.at[k][1]);
  const seek={},none=new Uint8Array(0);
  const take=(k,n)=>{const p=seek[k]||0;seek[k]=p+n;return (at[k]||none).subarray(p,p+n)};
  const rest=new Map(),R=new Float32Array(buffer.slice(base+head.at.rest[0],base+head.at.rest[0]+head.at.rest[1]));
  for(let i=0;i<R.length;i+=13)rest.set(R[i],R.subarray(i+1,i+13));
  const out=[];
  for(const s of head.sheets){
    const n=s.nv,dark=s.sort==='dark',stride=dark?12:16,wide=n>65536;
    // how many bytes go to each corner beside place and direction: tag, colour, label, place and direction of its own
    const own=4+(s.c?4:0)+(s.uv?8:0)+(s.local?16:0);
    const steps=s.nt.map(t=>t*3*(wide?4:2)),pad=x=>x+3&~3,whole=n*stride+n*own+steps.reduce((a,b)=>a+pad(b),0),box=new ArrayBuffer(whole);
    const V=new Float32Array(box,0,n*3),N=dark?null:new Uint32Array(box,n*12,n),A=new Uint8Array(box,n*stride,n*own),AF=new Float32Array(box,n*stride,n*own/4);
    const r0=take('row0',n),r1=take('row1',n),p=[0,1,2].map(k=>[0,1,2].map(b=>take('p'+k+b,n)));
    const [n0,n1,ao,ow]=dark?[]:['n0','n1','ao','own'].map(k=>take(k,n));
    const uv=s.uv&&[0,1].map(k=>[0,1,2].map(b=>take('u'+k+b,n))),col=s.c&&[0,1,2,3].map(k=>[0,1].map(b=>take('c'+k+b,n)));
    const cAt=0,uAt=s.c?1:0,tAt=uAt+(s.uv?2:0),pAt=tAt+1,w=own/4;
    let row=0,x=0,y=0,z=0,a=0,b=0,f=0,g=0,u=0,v=0,c0=0,c1=0,c2=0,c3=0,q,M=null,first=true;const un=q=>(q>>>1)^-(q&1);
    for(let i=0;i<n;i++){
      q=un(r0[i]|r1[i]<<8);if(q||first){row+=q;x=y=z=a=b=0;first=false;if(s.local)M=rest.get(row)}
      x+=un(p[0][0][i]|p[0][1][i]<<8|p[0][2][i]<<16);y+=un(p[1][0][i]|p[1][1][i]<<8|p[1][2][i]<<16);z+=un(p[2][0][i]|p[2][1][i]<<8|p[2][2][i]<<16);
      const X=x/8192,Y=y/8192,Z=z/8192;V[3*i]=X;V[3*i+1]=Y;V[3*i+2]=Z;
      const t=i*w,B=(t+tAt)*4;
      if(dark){A[B]=row&255;A[B+1]=row>>8;continue}
      a=a+n0[i]&255;b=b+n1[i]&255;f=f+ao[i]&255;g=g+ow[i]&255;
      N[i]=(Math.round(a*65535/254)|Math.round(b*65535/254)<<16)>>>0;
      A[B]=row&255;A[B+1]=row>>8;A[B+2]=Math.round(f*255/63);A[B+3]=Math.round(g*255/31);
      if(s.c){c0+=un(col[0][0][i]|col[0][1][i]<<8);c1+=un(col[1][0][i]|col[1][1][i]<<8);c2+=un(col[2][0][i]|col[2][1][i]<<8);c3+=un(col[3][0][i]|col[3][1][i]<<8);const C=(t+cAt)*4;A[C]=c0;A[C+1]=c1;A[C+2]=c2;A[C+3]=c3}
      if(s.uv){u+=un(uv[0][0][i]|uv[0][1][i]<<8|uv[0][2][i]<<16);v+=un(uv[1][0][i]|uv[1][1][i]<<8|uv[1][2][i]<<16);AF[t+uAt]=u/8192;AF[t+uAt+1]=v/8192}
      if(s.local){
        // the same corner in the space of the part's own shape, for patterns that go through the whole piece
        const dx=X-M[9],dy=Y-M[10],dz=Z-M[11];AF[t+pAt]=M[0]*dx+M[1]*dy+M[2]*dz;AF[t+pAt+1]=M[3]*dx+M[4]*dy+M[5]*dz;AF[t+pAt+2]=M[6]*dx+M[7]*dy+M[8]*dz;
        let ex=a/127-1,ey=b/127-1,ez=1-Math.abs(ex)-Math.abs(ey);if(ez<0){const k=-ez;ex+=ex>=0?-k:k;ey+=ey>=0?-k:k}
        // directions go the other way round: by the transposed of the part's placing
        const D=M.placing||(M.placing=turn(M)),lx=D[0]*ex+D[1]*ey+D[2]*ez,ly=D[3]*ex+D[4]*ey+D[5]*ez,lz=D[6]*ex+D[7]*ey+D[8]*ez,l=127/(Math.hypot(lx,ly,lz)||1),L=(t+pAt+3)*4;
        A[L]=Math.round(lx*l);A[L+1]=Math.round(ly*l);A[L+2]=Math.round(lz*l);A[L+3]=0;
      }
    }
    let off=n*(stride+own);const idx=[];
    s.nt.forEach((m,k)=>{
      const I=new(wide?Uint32Array:Uint16Array)(box,off,m*3),i=['a','b','c'].map(c=>[0,1,2].map(b=>take('i'+k+c+b,m)));let a=0;
      for(let t=0;t<m;t++){a+=i[0][0][t]|i[0][1][t]<<8|i[0][2][t]<<16;const b=a+(i[1][0][t]|i[1][1][t]<<8|i[1][2][t]<<16);I[3*t]=a;I[3*t+1]=b;I[3*t+2]=b+un(i[2][0][t]|i[2][1][t]<<8|i[2][2][t]<<16)}
      idx.push([off,steps[k]]);off+=pad(steps[k]);
    });
    out.push({sort:s.sort,nook:s.nook,spare:s.spare,nv:n,color:!!s.c,uv:!!s.uv,local:!!s.local,lo:s.lo,hi:s.hi,box:s.box,attr:[n*stride,n*own],idx,data:box});
  }
  const cloud=new Float32Array(head.cloud*3),un=q=>(q>>>1)^-(q&1);
  for(let k=0;k<3;k++){const [a,b,c]=[0,1,2].map(j=>take('q'+k+j,head.cloud));let x=0;for(let i=0;i<head.cloud;i++){x+=un(a[i]|b[i]<<8|c[i]<<16);cloud[3*i+k]=x/8192}}
  const raw=k=>buffer.slice(base+head.at[k][0],base+head.at[k][0]+head.at[k][1]);
  return {rows:head.rows,sheets:out,nooks:raw('nooks'),balls:raw('balls'),shine:raw('shine'),breaks:raw('breaks'),cloud:cloud.buffer};
}
// the transposed of the placing, from its inverse
function turn(M){
  const [a,b,c,d,e,f,g,h,i]=M,D=a*(e*i-f*h)-b*(d*i-f*g)+c*(d*h-e*g);
  return [(e*i-f*h)/D,(f*g-d*i)/D,(d*h-e*g)/D,(c*h-b*i)/D,(a*i-c*g)/D,(b*g-a*h)/D,(b*f-c*e)/D,(c*d-a*f)/D,(a*e-b*d)/D];
}
if(typeof module!=='undefined'){module.exports={unpack};return}
if(typeof window==='undefined'){
  const stream=typeof DecompressionStream==='function';
  if(!stream)importScripts('pako_inflate.min.js');
  onmessage=async e=>{
    try{
      const r=await fetch(e.data);if(!r.ok)throw Error('HTTP '+r.status);
      const total=+r.headers.get('content-length')||0,reader=r.body&&r.body.getReader(),parts=[];let got=0;
      if(reader)for(;;){const {done,value}=await reader.read();if(done)break;parts.push(value);got+=value.length;postMessage({got,total})}
      else{const b=new Uint8Array(await r.arrayBuffer());parts.push(b);got=b.length}
      const z=new Uint8Array(got);let p=0;for(const x of parts){z.set(x,p);p+=x.length}
      const raw=stream?new Uint8Array(await new Response(new Blob([z]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()):pako.ungzip(z),room=unpack(raw.byteOffset===0&&raw.byteLength===raw.buffer.byteLength?raw.buffer:raw.slice().buffer);
      postMessage({room},[...room.sheets.map(s=>s.data),room.nooks,room.balls,room.shine,room.breaks,room.cloud]);
    }catch(err){postMessage({error:String(err&&err.message||err)})}
  };
  return;
}
// ---- the game's side of it
const files=window.pocketFiles||{},me=document.currentScript?document.currentScript.src:'room.js',jobs=new Map();
window.pocketRooms={
  // starts fetching; asking twice costs nothing
  want(n){
    if(jobs.has(n)&&!jobs.get(n).error)return;
    const job={got:0,total:files[n]?files[n][1]:0,room:null,error:''};jobs.set(n,job);
    if(!files[n]){job.error='no such room';return}
    const w=new Worker(me);job.worker=w;
    w.onmessage=e=>{if(e.data.room){job.room=e.data.room;w.terminate();job.worker=null}else if(e.data.error){job.error=e.data.error;w.terminate()}else job.got=e.data.got};
    w.onerror=e=>{job.error=e.message||'worker';w.terminate()};
    w.postMessage(new URL(files[n][0],location.href).href);
  },
  // -2 failed, -1 ready, otherwise how much has come, 0 to 100
  state(n){const j=jobs.get(n);if(!j)return 0;if(j.error)return -2;if(j.room)return -1;return j.total?Math.min(99,Math.floor(j.got/j.total*100)):0},
  // whatever failed is fetched again when the player says so
  retry(){for(const [n,j] of [...jobs])if(j.error){jobs.delete(n);this.want(n)}},
  list(n){const r=jobs.get(n).room;return JSON.stringify({rows:r.rows,sheets:r.sheets.map(({data,...x})=>x)})},
  sheet(n,k){const s=jobs.get(n).room.sheets[k],d=s.data;s.data=null;return d},
  part(n,k){return jobs.get(n).room[k]},
  drop(n){jobs.delete(n)},
};
})();

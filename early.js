// The graphics card's programs are compiled side by side while the engine is still being downloaded,
// so that neither the first picture nor the first blow has to wait for them. programs.js holds their
// text, taken down from a test run. Whatever is not on the list is compiled the ordinary way.
(() => {
'use strict';
// How long the game itself has been at work since it was last asked, in thousandths of a second.
const next=window.requestAnimationFrame.bind(window);
let work=0;
window.requestAnimationFrame=call=>next(time=>{const from=performance.now();try{call(time)}finally{work+=performance.now()-from}});
window.pocketWork=()=>{const was=work;work=0;return was};
const canvas=document.getElementById('game');
const apple=/AppleWebKit/i.test(navigator.userAgent)&&!/Chrome|Chromium|Edg\//i.test(navigator.userAgent);
const asked=new URLSearchParams(location.search).get('compat');
window.pocketCompatible=asked==='1'||(asked!=='0'&&apple);
// The same wishes the engine has, or it would not accept the canvas as its own.
const gl=canvas.getContext('webgl2',{alpha:false,depth:true,stencil:false,antialias:false,premultipliedAlpha:true,preserveDrawingBuffer:window.pocketCompatible,powerPreference:'high-performance',failIfMajorPerformanceCaveat:false,desynchronized:false});
if(!gl)return;
gl.getExtension('KHR_parallel_shader_compile');
// Waits until the graphics card has finished everything asked of it so far, and tells the time.
const dot=new Uint8Array(4);
window.pocketFinish=()=>{const was=gl.getParameter(gl.READ_FRAMEBUFFER_BINDING);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,null);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,dot);gl.bindFramebuffer(gl.READ_FRAMEBUFFER,was);return performance.now()};
const own={};
for(const k of ['createShader','shaderSource','compileShader','getShaderParameter','attachShader','linkProgram','deleteProgram','transformFeedbackVaryings'])own[k]=gl[k].bind(gl);
const V=gl.VERTEX_SHADER,F=gl.FRAGMENT_SHADER,known=new Map();
const half=(kind,text)=>{const s=own.createShader(kind);own.shaderSource(s,text);own.compileShader(s);return s};
const build=(v,f)=>{const p=gl.createProgram();own.attachShader(p,half(V,v));own.attachShader(p,half(F,f));own.linkProgram(p);return p};
// The engine asks for every program of the room in two editions, with and without its own camera curve,
// depending on whether the picture is drawn straight onto the canvas or smaller first. The game brings a
// curve of its own and leaves the engine's straight, so both paint the same and one does for both.
const scene=text=>text.includes('#define MAX_ROUGHNESS_LOD');
const bare=text=>scene(text)?text.replace('#define APPLY_TONEMAPPING\n',''):text;
const keep=(a,b,p)=>{if(!known.has(a))known.set(a,new Map());known.get(a).set(b,p);p.kept=true;return p};
const list=window.pocketPrograms;
if(list&&!new URLSearchParams(location.search).has('slow')){
  // every text is a row of line numbers: the step from one to the next, runs of +1 kept as a count
  const text=row=>{const out=[];let at=-1;for(const x of row){if(Array.isArray(x)){for(let i=0;i<x[0];i++)out.push(list.lines[++at])}else{at+=x;out.push(list.lines[at])}}return out.join('\n')};
  const texts=list.texts.map(text);
  for(const [v,f] of list.programs){
    const a=bare(texts[v]),b=bare(texts[f]);
    if(!(known.has(a)&&known.get(a).has(b)))keep(a,b,build(a,b));
  }
}
window.pocketPrograms=null;
// The engine also compiles every surface for rooms with baked light maps. There are none here.
const idle=text=>scene(text)&&!text.includes('#define DISABLE_LIGHTMAP');
let blank=null;
gl.createShader=kind=>{const s=own.createShader(kind);s.kind=kind;return s};
gl.shaderSource=(s,text)=>{s.text=text;s.sent=false};
gl.compileShader=s=>{
  const t=s.core=bare(s.text);
  s.late=idle(t)||known.has(t)||(s.kind===F&&[...known.values()].some(m=>m.has(t)));
  if(!s.late)send(s);
};
const send=s=>{if(s.sent)return;own.shaderSource(s,s.text);own.compileShader(s);s.sent=true};
gl.getShaderParameter=(s,what)=>s.late&&what===gl.COMPILE_STATUS?true:own.getShaderParameter(s,what);
gl.attachShader=(p,s)=>{(p.halves=p.halves||{})[s.kind]=s};
gl.transformFeedbackVaryings=(p,...rest)=>{p.feedback=true;own.transformFeedbackVaryings(p,...rest)};
gl.deleteProgram=p=>{if(p!==blank&&!p.kept)own.deleteProgram(p)};
// Called by the engine in place of linking. Gives back the program to use from now on, or nothing.
// The same text is never compiled twice: whoever asks for it again gets the one that is there.
window.pocketLink=p=>{
  const v=p.halves[V],f=p.halves[F];
  if(!p.feedback){
    if(idle(v.text))return blank=blank||build('#version 300 es\nvoid main(){gl_Position=vec4(0.0);}','#version 300 es\nprecision mediump float;out vec4 c;void main(){c=vec4(0.0);}');
    const e=known.get(v.core)&&known.get(v.core).get(f.core);
    if(e)return e;
    keep(v.core,f.core,p);
  }
  for(const s of [v,f]){send(s);own.attachShader(p,s)}
  own.linkProgram(p);
  return null;
};
})();

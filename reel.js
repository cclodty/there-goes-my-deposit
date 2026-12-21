// Turns the replay into a video file. The game plays its replay once from the start without its controls;
// the canvas and the game's own sound are recorded, nothing of the page around them. The game asks through
// window.pocketReel; the page shows how far the recording has got and, at the end, the file.
(() => {
'use strict';
const $=id=>document.getElementById(id);

// ---- the sound
// Whatever the game sends to the speakers passes one mixer of ours first. The recording listens in there,
// and the speakers can be kept quiet for a player who has turned the sound off.
const native={connect:AudioNode.prototype.connect,disconnect:AudioNode.prototype.disconnect};
const desks=new Map();
function desk(ctx){
 let d=desks.get(ctx);
 if(!d){
  const mix=ctx.createGain(),speaker=ctx.createGain();
  native.connect.call(mix,speaker);
  native.connect.call(speaker,ctx.destination);
  d={mix,speaker,tape:null};
  desks.set(ctx,d);
 }
 return d;
}
const speakers=n=>typeof AudioDestinationNode!=='undefined'&&n instanceof AudioDestinationNode;
AudioNode.prototype.connect=function(to,...more){
 if(speakers(to)){native.connect.call(this,desk(to.context).mix,...more);return to}
 return native.connect.call(this,to,...more);
};
AudioNode.prototype.disconnect=function(...a){
 if(speakers(a[0])){
  const d=desks.get(a[0].context);
  if(d){try{native.disconnect.call(this,d.mix,...a.slice(1))}catch(e){}return}
 }
 return native.disconnect.apply(this,a);
};

// ---- the recording
// H.264 at level 5.1 covers the largest canvas the page makes at sixty pictures a second.
const KINDS=[['video/mp4;codecs=avc1.640033,mp4a.40.2','mp4'],['video/mp4;codecs=avc1.640028,mp4a.40.2','mp4'],['video/mp4;codecs=avc1.42E01E,mp4a.40.2','mp4'],['video/mp4','mp4'],
 ['video/webm;codecs=vp9,opus','webm'],['video/webm;codecs=vp8,opus','webm'],['video/webm','webm']];
function kind(){
 if(typeof MediaRecorder!=='function'||typeof MediaRecorder.isTypeSupported!=='function'||!HTMLCanvasElement.prototype.captureStream)return null;
 for(const k of KINDS){try{if(MediaRecorder.isTypeSupported(k[0]))return k}catch(e){}}
 return null;
}
let job=null,link='';
const live=j=>j&&(j.state==='starting'||j.state==='recording'||j.state==='saving');
function release(j){
 if(j.released)return;
 j.released=true;
 const d=j.desk;
 if(d){
  if(d.tape){try{native.disconnect.call(d.mix,d.tape)}catch(e){}d.tape=null}
  if(j.quiet)d.speaker.gain.value=1;
 }
 if(j.hop)j.hop.close().catch(()=>{});
 for(const t of j.picture.getTracks())t.stop();
}
// Hands the keys back to the game after a button of the page took them.
function game(){const c=$('game');if(c)c.focus()}
function bar(on,text,part){
 const b=$('reel-bar');
 b.hidden=!on;
 if(text)$('reel-time').textContent=text;
 if(part!==undefined)$('reel-run').style.transform='scaleX('+Math.max(.02,Math.min(1,part))+')';
}
function fail(j,why){
 if(!live(j))return;
 j.state='failed';j.error=why;j.parts=[];
 try{if(j.rec.state!=='inactive')j.rec.stop()}catch(e){}
 release(j);bar(false);show(j,null);
}
// The browser would not even begin: the player still hears why.
function refuse(why){show({began:0,ext:'',error:why},null)}
function finished(j){
 release(j);bar(false);
 if(j.state!=='saving')return;
 const blob=new Blob(j.parts,{type:j.type});
 j.parts=[];
 if(!blob.size){j.state='saving';fail(j,'錄唔到畫面，請再試一次。');return}
 j.state='ready';
 show(j,blob);
}
function show(j,blob){
 if(link)URL.revokeObjectURL(link);
 link=blob?URL.createObjectURL(blob):'';
 const view=$('reel-view'),share=$('reel-share'),save=$('reel-save');
 $('reel-title').textContent=blob?'影片整好喇':'錄唔到影片';
 const seconds=j.began?(performance.now()-j.began)/1000:0;
 $('reel-note').textContent=blob?seconds.toFixed(1)+' 秒　·　'+(blob.size/1048576).toFixed(1)+' MB　·　'+j.ext.toUpperCase():j.error;
 view.hidden=!blob;save.hidden=!blob;share.hidden=true;
 if(blob){
  const name=(j.name||'爛咗我賠').replace(/[\\/:*?"<>|]+/g,'-')+'.'+j.ext;
  view.src=link;view.play().catch(()=>{});
  save.href=link;save.download=name;
  const file=new File([blob],name,{type:j.type});
  let can=false;
  try{can=!!(navigator.canShare&&navigator.canShare({files:[file]}))}catch(e){}
  share.hidden=!can;
  save.classList.toggle('main',!can);
  share.onclick=()=>navigator.share({files:[file],title:'爛咗我賠！'}).catch(()=>{});
 }
 $('reel').hidden=false;
 // Keys go to the panel while it is open, not to the game behind it.
 (!share.hidden?share:!save.hidden?save:$('reel-close')).focus();
}
function close(){
 $('reel').hidden=true;
 const view=$('reel-view');view.pause();view.removeAttribute('src');view.load();
 if(link){URL.revokeObjectURL(link);link=''}
 if(job&&!live(job))job=null;
 game();
}
window.pocketReel={
 // 'mp4' or 'webm' as this browser records, '' when it cannot
 can(){const k=kind();return k?k[1]:''},
 // fps: pictures a second. quiet: keep the speakers silent; the recording still has the sound.
 start(fps,quiet){
  if(live(job))return false;
  if(!$('reel').hidden)close();
  const k=kind(),canvas=$('game');
  if(!k)return false;
  let picture;
  try{picture=canvas.captureStream(fps)}catch(e){refuse('呢個瀏覽器錄唔到遊戲畫面。');return false}
  const tracks=picture.getVideoTracks();
  const ctx=[...desks.keys()].filter(c=>c.state!=='closed').pop();
  const j={state:'starting',parts:[],type:k[0].split(';')[0],ext:k[1],desk:null,quiet:!!quiet,picture,hop:null,began:0,error:'',
   size:canvas.width+'x'+canvas.height};
  if(ctx){
   const d=j.desk=desk(ctx);
   try{
    d.tape=ctx.createMediaStreamDestination();native.connect.call(d.mix,d.tape);
    let sound=d.tape.stream.getAudioTracks();
    // AAC takes 44.1 or 48 kHz, but some sound cards run the page at 96 or 192 kHz: the sound then
    // passes a second, 48 kHz context on its way to the recorder.
    if(k[0].includes('mp4a')&&ctx.sampleRate!==44100&&ctx.sampleRate!==48000){
     try{
      const hop=new AudioContext({sampleRate:48000}),to=hop.createMediaStreamDestination();
      hop.createMediaStreamSource(d.tape.stream).connect(to);hop.resume().catch(()=>{});
      j.hop=hop;sound=to.stream.getAudioTracks();
     }catch(e){}
    }
    tracks.push(...sound);
   }catch(e){d.tape=null}
   if(quiet)d.speaker.gain.value=0;
  }
  const rate=Math.round(Math.min(12e6,Math.max(2.5e6,canvas.width*canvas.height*fps*.085)));
  try{j.rec=new MediaRecorder(new MediaStream(tracks),{mimeType:k[0],videoBitsPerSecond:rate,audioBitsPerSecond:160000})}
  catch(e){release(j);refuse('呢個瀏覽器錄唔到影片。');return false}
  j.rec.ondataavailable=e=>{if(e.data&&e.data.size&&j.state!=='failed'&&j.state!=='canceled')j.parts.push(e.data)};
  j.rec.onstart=()=>{if(j.state==='starting'){j.state='recording';j.began=performance.now()}};
  j.rec.onerror=e=>fail(j,'錄影出錯：'+((e.error&&e.error.name)||'原因不明'));
  j.rec.onstop=()=>finished(j);
  job=j;
  try{j.rec.start(1000)}catch(e){job=null;release(j);refuse('呢個瀏覽器錄唔到影片。');return false}
  bar(true,'準備錄影',0);
  return true;
 },
 // starting, recording, saving, ready, failed, canceled or idle
 state(){return job?job.state:'idle'},
 progress(done,total){
  const j=job;
  if(!j||j.state!=='recording')return;
  const canvas=$('game');
  if(canvas.width+'x'+canvas.height!==j.size){fail(j,'畫面大細變咗，錄影停咗，請再試一次。');return}
  bar(true,'錄緊影片　'+Math.min(done,total).toFixed(1)+' / '+total.toFixed(1)+' 秒',done/total);
 },
 // The replay is over: what has been recorded becomes the file.
 finish(name){
  const j=job;
  if(!j||j.state!=='recording')return;
  j.state='saving';j.name=String(name||'');
  try{j.rec.stop()}catch(e){fail(j,'錄影出錯，請再試一次。')}
 },
 cancel(){
  const j=job;
  if(!live(j))return;
  j.state='canceled';j.parts=[];
  try{if(j.rec.state!=='inactive')j.rec.stop()}catch(e){}
  release(j);bar(false);
 },
 // where the game can be found, for the end of the video
 address(){return (location.host+location.pathname).replace(/\/(index\.html)?$/,'')},
};
$('reel-stop').addEventListener('click',()=>{window.pocketReel.cancel();game()});
$('reel').addEventListener('keydown',e=>{if(e.key==='Escape'){e.preventDefault();close()}});
$('reel-close').addEventListener('click',close);
// A hidden page draws nothing, so a recording cannot go on through it.
document.addEventListener('visibilitychange',()=>{if(document.hidden&&live(job))fail(job,'轉咗去第二個畫面，錄影停咗，請再試一次。')});
})();

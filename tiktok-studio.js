(() => {
"use strict";
const $=id=>document.getElementById(id);
const canvas=document.querySelector("#preview"),ctx=canvas.getContext("2d");
const coverInput=document.querySelector("#cover-file"),audioInput=document.querySelector("#audio-file");
const playButton=document.querySelector("#play-selection"),recordButton=document.querySelector("#record"),status=document.querySelector("#status");
const audio=new Audio();audio.preload="metadata";
const wave=$("waveform"),waveCtx=wave.getContext("2d"),waveScroll=$("wave-scroll");
let cover=null,coverUrl=null,audioUrl=null,raf=0,startedAt=0,recording=false,recorder=null;
let audioContext=null,sourceNode=null,destination=null,audioBuffer=null;
let clipStart=0,clipEnd=25,zoom=1,dragHandle=null,previewStage="intro",motionStyle="cinematic",motionStrength=.6,previewStartedAt=performance.now();
const W=720,H=1280,DURATION=25;
const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function setStatus(s){status.textContent=s}
function formatTime(s){if(!Number.isFinite(s))return"—";s=Math.max(0,s);const m=Math.floor(s/60),sec=s-m*60;return m+":"+sec.toFixed(1).padStart(4,"0")}
function getClip(){return{start:clipStart,end:clipEnd,duration:clipEnd-clipStart}}
function ready(){recordButton.disabled=!(cover&&audio.src&&Number.isFinite(audio.duration)&&audio.duration>0)}
function updateClipUI(){
 const startRange=$("clip-range-start"),endRange=$("clip-range-end"),handles=$("wave-handles");if(startRange&&endRange){const max=audio.duration||274;startRange.max=max;endRange.max=max;startRange.value=clipStart;endRange.value=clipEnd;if(handles)handles.style.width=wave.width+"px";$("start-marker-label").textContent="НАЧАЛО · "+formatTime(clipStart);$("end-marker-label").textContent="КОНЕЦ · "+formatTime(clipEnd);$("start-marker-label").style.left=(clipStart/max*100)+"%";$("end-marker-label").style.left=(clipEnd/max*100)+"%"}
 $("clip-start-time").value=clipStart.toFixed(1);$("clip-end-time").value=clipEnd.toFixed(1);
 $("clip-length").textContent=(clipEnd-clipStart).toFixed(1)+" сек.";
 $("duration").textContent="Выбрано: "+formatTime(clipStart)+" – "+formatTime(clipEnd)+" ("+(clipEnd-clipStart).toFixed(1)+" сек.)";
 drawWave();
}
function clampClip(which,value){
 const duration=audio.duration||0;value=Math.max(0,Math.min(duration,Number(value)||0));
 if(which==="start")clipStart=Math.min(value,clipEnd-.1);
 else clipEnd=Math.max(value,clipStart+.1);
 if(clipEnd-clipStart>DURATION){if(which==="start")clipStart=clipEnd-DURATION;else clipEnd=clipStart+DURATION}
 clipStart=Math.max(0,clipStart);clipEnd=Math.min(duration,clipEnd);
 updateClipUI();
 syncPlaybackToClip(which);
}
function syncPlaybackToClip(which){
 if(!audio.src||!Number.isFinite(audio.duration))return;
 if(which==="start"){
  const resume=!audio.paused;
  audio.pause();
  audio.currentTime=clipStart;
  if(resume){audio.play().then(()=>{playButton.textContent="Ⅱ Пауза"}).catch(()=>setStatus("Не удалось продолжить прослушивание с новой позиции."));}
  else{playButton.textContent="▶ Прослушать выделение";}
 }else if(!audio.paused&&audio.currentTime>=clipEnd){stopAudition();}
}
async function loadImage(file){
 if(!file||!file.type.startsWith("image/")){setStatus("Выбери именно файл изображения PNG, JPG или WebP.");return}
 setStatus("Открываю обложку…");
 try{
  let decoded;
  if("createImageBitmap" in window){decoded=await createImageBitmap(file)}
  else{decoded=await new Promise((resolve,reject)=>{const img=new Image();const url=URL.createObjectURL(file);img.onload=()=>{URL.revokeObjectURL(url);resolve(img)};img.onerror=()=>{URL.revokeObjectURL(url);reject(new Error("decode failed"))};img.src=url})}
  if(cover&&typeof cover.close==="function")cover.close();
  cover=decoded;
  ready();
  draw(previewStage==="intro"?0:previewStage==="middle"?10:22);
  $("cover-name").textContent=file.name;
  setStatus("Обложка загружена: "+file.name);
 }catch(error){
  cover=null;
  ready();
  draw(previewStage==="intro"?0:previewStage==="middle"?10:22);
  setStatus("Не удалось открыть обложку. Сохрани изображение в формате JPG или PNG и выбери его снова.");
 }
}
coverInput.addEventListener("change",()=>{const file=coverInput.files&&coverInput.files[0];if(file)loadImage(file);});
audioInput.addEventListener("change",async()=>{const f=audioInput.files[0];if(!f)return;if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(f);audio.src=audioUrl;audio.load();$("audio-name").textContent=f.name;$("editor-filename").textContent=f.name;setStatus("Загружаю песню и строю звуковую волну…");
 try{if(!audioContext)audioContext=new(window.AudioContext||window.webkitAudioContext)();const bytes=await f.arrayBuffer();audioBuffer=await audioContext.decodeAudioData(bytes.slice(0));drawWave();}
 catch(e){audioBuffer=null;setStatus("Не удалось построить волну для этого файла. Прослушивание может быть доступно, если браузер его поддерживает.");}
});
audio.addEventListener("loadedmetadata",()=>{clipStart=0;clipEnd=Math.min(DURATION,audio.duration);$("open-audio-editor").disabled=false;playButton.disabled=false;ready();updateClipUI();drawWave();setStatus("Песня загружена. Открой аудиоредактор, чтобы точно выбрать отрывок.")});
audio.addEventListener("error",()=>setStatus("Браузер не смог прочитать этот аудиофайл."));
function openEditor(){if(!audio.src)return;$("audio-editor").hidden=false;drawWave();$("audio-editor").scrollIntoView({behavior:"smooth",block:"center"})}
$("open-audio-editor").addEventListener("click",openEditor);
$("close-audio-editor").addEventListener("click",()=>{$("audio-editor").hidden=true;stopAudition()});
$("apply-clip").addEventListener("click",()=>{$("audio-editor").hidden=true;updateClipUI();setStatus("Фрагмент выбран: "+formatTime(clipStart)+" – "+formatTime(clipEnd)+". Можно создавать видео.")});
$("clip-start-time").addEventListener("change",e=>clampClip("start",e.target.value));
$("clip-end-time").addEventListener("change",e=>clampClip("end",e.target.value));
$("clip-range-start").addEventListener("input",e=>clampClip("start",e.target.value));
$("clip-range-end").addEventListener("input",e=>clampClip("end",e.target.value));
waveScroll.addEventListener("pointerdown",event=>{
 if(!audioBuffer||!Number.isFinite(audio.duration)||event.target.closest("input[type=range]"))return;
 const rect=wave.getBoundingClientRect(),viewport=waveScroll.getBoundingClientRect();
 if(!rect.width||event.clientY<rect.top||event.clientY>rect.bottom||event.clientX<viewport.left||event.clientX>viewport.right)return;
 const ratio=Math.max(0,Math.min(1,(event.clientX-rect.left)/rect.width));
 const position=ratio*audio.duration;
 const midpoint=(clipStart+clipEnd)/2;
 const which=position<=midpoint?"start":"end";
 clampClip(which,position);
});
function drawWave(){
 if(!wave||!audio.duration)return;
 const pxPerSecond=4*zoom,width=Math.max(600,Math.ceil(audio.duration*pxPerSecond));
 wave.width=Math.min(24000,width);wave.height=176;wave.style.width=wave.width+"px";wave.style.height="176px";const handles=$("wave-handles");if(handles)handles.style.width=wave.width+"px";
 const w=wave.width,h=wave.height,mid=91,tickStep=zoom<.8?30:zoom<1.5?10:5;waveCtx.clearRect(0,0,w,h);waveCtx.fillStyle="#0a1425";waveCtx.fillRect(0,0,w,h);
 waveCtx.strokeStyle="#ffffff12";waveCtx.lineWidth=1;
 for(let sec=0;sec<=audio.duration;sec+=tickStep){const x=sec*pxPerSecond;waveCtx.beginPath();waveCtx.moveTo(x,0);waveCtx.lineTo(x,h);waveCtx.stroke();waveCtx.fillStyle="#a8bdd3";waveCtx.font="11px Arial";waveCtx.fillText(formatTime(sec),x+3,13)}
 if(audioBuffer){const data=audioBuffer.getChannelData(0),samplesPerPixel=Math.max(1,Math.floor(data.length/w));waveCtx.strokeStyle="#69d9df";waveCtx.lineWidth=1;for(let x=0;x<w;x++){const from=x*samplesPerPixel,to=Math.min(data.length,from+samplesPerPixel);let min=1,max=-1;for(let i=from;i<to;i+=Math.max(1,Math.floor(samplesPerPixel/32))){const v=data[i];if(v<min)min=v;if(v>max)max=v}waveCtx.beginPath();waveCtx.moveTo(x,mid+min*67);waveCtx.lineTo(x,mid+max*67);waveCtx.stroke()}}
 const sx=clipStart*pxPerSecond,ex=clipEnd*pxPerSecond;waveCtx.fillStyle="#02081799";waveCtx.fillRect(0,20,sx,h-20);waveCtx.fillRect(ex,20,w-ex,h-20);
 waveCtx.fillStyle="#69d9df22";waveCtx.fillRect(sx,20,ex-sx,h-20);
 [sx,ex].forEach((x,i)=>{waveCtx.strokeStyle="#e8ffff";waveCtx.lineWidth=3;waveCtx.beginPath();waveCtx.moveTo(x,18);waveCtx.lineTo(x,h);waveCtx.stroke();waveCtx.fillStyle="#69d9df";waveCtx.beginPath();waveCtx.moveTo(x-8,20);waveCtx.lineTo(x+8,20);waveCtx.lineTo(x,32);waveCtx.closePath();waveCtx.fill();waveCtx.fillStyle="#071523";waveCtx.font="bold 10px Arial";waveCtx.fillText(i===0?"НАЧАЛО":"КОНЕЦ",x+5,47)});
 if(!audio.paused&&Number.isFinite(audio.currentTime)){const px=audio.currentTime*pxPerSecond;waveCtx.strokeStyle="#fff3a6";waveCtx.lineWidth=2;waveCtx.beginPath();waveCtx.moveTo(px,16);waveCtx.lineTo(px,h);waveCtx.stroke();waveCtx.fillStyle="#fff3a6";waveCtx.beginPath();waveCtx.arc(px,16,5,0,Math.PI*2);waveCtx.fill();}
 $("zoom-label").textContent=zoom.toFixed(zoom%1?1:0)+"×";
}
$("zoom-in").addEventListener("click",()=>{zoom=Math.min(8,zoom*1.5);drawWave()});
$("zoom-out").addEventListener("click",()=>{zoom=Math.max(.5,zoom/1.5);drawWave()});

function getTextStyle(prefix){const family=$(prefix+"-font")?.value||"Montserrat";const color=$(prefix+"-color")?.value||"#ffffff";const weight=prefix==="intro"?"600":"700";const size=prefix==="intro"?34:prefix==="middle"?37:39;return{font:weight+" "+size+"px \""+family+"\", sans-serif",color}}
async function refreshCaptionPreview(){const prefixes=["intro","middle","title"];await Promise.all(prefixes.map(prefix=>{const style=getTextStyle(prefix);return document.fonts.load(style.font)}));draw(previewStage==="intro"?0:previewStage==="middle"?10:22)}
function bird(x,y,scale,angle,alpha=1,wing=0){
 ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);ctx.globalAlpha=alpha;ctx.strokeStyle="#111827";ctx.lineWidth=5;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-25,0);ctx.quadraticCurveTo(-8,-19-Math.sin(wing)*8,0,-2);ctx.quadraticCurveTo(10,-19+Math.sin(wing)*8,26,-1);ctx.stroke();ctx.restore()
}
function drawBirdFlock(t,strength){
 const count=motionStyle==="birds"?22:15;
 for(let i=0;i<count;i++){
  const speed=(14+(i%5)*5)*strength;
  const phase=(t*speed+i*83)%(H+180);
  const drift=Math.sin(t*.45+i*1.7)*42*strength;
  const x=55+(i*137)%610+drift;
  const y=H-phase;
  const scale=(.32+(i%4)*.12)*(0.7+strength*.45);
  bird(x,y,scale,Math.sin(t*.7+i)*.16,.2+(i%3)*.1, t*4+i);
 }
}
function drawFog(t,strength){
 if(strength<=0||motionStyle==="birds"||motionStyle==="subtle")return;
 ctx.save();ctx.globalCompositeOperation="screen";ctx.filter="blur(28px)";
 for(let i=0;i<5;i++){
  const drift=(t*18*strength+i*173)%(W+260)-130;
  const y=H*(.48+(i%3)*.12)+Math.sin(t*.35+i)*24*strength;
  const g=ctx.createRadialGradient(drift,y,8,drift,y,145+strength*90);
  g.addColorStop(0,"rgba(177,211,220,"+(.055*strength)+")");g.addColorStop(1,"rgba(177,211,220,0)");
  ctx.fillStyle=g;ctx.beginPath();ctx.ellipse(drift,y,210+strength*90,42+strength*18,0,0,Math.PI*2);ctx.fill();
 }
 ctx.restore();ctx.filter="none";
}
function draw(t){
 const strength=motionStrength,active=motionStyle!=="subtle";
 ctx.clearRect(0,0,W,H);const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,"#0a1325");grad.addColorStop(1,"#1c2638");ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
 if(cover){
  const camera=active?1.015+Math.sin(t*.42)*.008*strength+Math.min(t/25,.025)*strength:1.015;
  const iw=cover.width*camera,ih=cover.height*camera,scale=Math.max(W/iw,H/ih),dw=iw*scale,dh=ih*scale;
  const panX=active?Math.sin(t*.22)*12*strength:0,panY=active?Math.cos(t*.19)*8*strength:0;
  ctx.save();ctx.globalAlpha=.96;ctx.drawImage(cover,(W-dw)/2+panX,(H-dh)/2+panY,dw,dh);ctx.restore();
  ctx.fillStyle="rgba(4,10,22,.31)";ctx.fillRect(0,0,W,H);
 }else{ctx.fillStyle="#ccecff";ctx.font="700 48px Arial";ctx.textAlign="center";ctx.fillText("ЗАГРУЗИ ОБЛОЖКУ",W/2,H/2)}
 drawFog(t,strength);
 if(motionStyle!=="fog"&&motionStyle!=="subtle")drawBirdFlock(t,strength);
 const intro=$("intro-text").value,middle=$("middle-text").value,title=$("title-text").value;ctx.textAlign="center";ctx.shadowColor="#000";ctx.shadowBlur=18;
 if(t<3.5){const style=getTextStyle("intro");ctx.font=style.font;ctx.fillStyle=style.color;wrap(intro,W/2,H-300,590,44)}
 else if(t<18){const style=getTextStyle("middle");ctx.font=style.font;ctx.fillStyle=style.color;wrap(middle,W/2,H-245,590,48)}
 else{const style=getTextStyle("title");ctx.font=style.font;ctx.fillStyle=style.color;wrap(title,W/2,H-270,600,52);ctx.fillStyle="#c4e8ed";ctx.font="500 20px Arial";ctx.fillText("МУЗЫКАЛЬНАЯ ВОЛНА",W/2,H-145)}
 ctx.shadowBlur=0;ctx.fillStyle="#ffffffaa";ctx.font="500 16px Arial";ctx.fillText("9:16  ·  "+formatTime(t)+" / "+formatTime(getClip().duration),W/2,54)
}
function previewAnimationLoop(){
 if(!recording){
  const base=previewStage==="intro"?0:previewStage==="middle"?10:22;
  const t=base+(performance.now()-previewStartedAt)/1000%2.2;
  draw(t);
 }
 requestAnimationFrame(previewAnimationLoop);
}
$("motion-style").addEventListener("change",e=>{motionStyle=e.target.value;draw(previewStage==="intro"?0:previewStage==="middle"?10:22)});
$("motion-strength").addEventListener("input",e=>{motionStrength=Number(e.target.value)/100;$("motion-strength-value").textContent=e.target.value+"%";});
$( "preview-stage").addEventListener("change",e=>{previewStage=e.target.value;refreshCaptionPreview().catch(()=>draw(previewStage==="intro"?0:previewStage==="middle"?10:22))});
["intro-text","middle-text","title-text","intro-font","middle-font","title-font","intro-color","middle-color","title-color"].forEach(id=>$(id).addEventListener("input",()=>{const prefix=id.startsWith("intro")?"intro":id.startsWith("middle")?"middle":"title";previewStage=prefix;$( "preview-stage").value=prefix;refreshCaptionPreview().catch(()=>draw(previewStage==="intro"?0:previewStage==="middle"?10:22))}));
function wrap(text,x,y,maxWidth,lineHeight){const words=text.trim().split(/\s+/);let line="",lines=[];for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word}else line=test}if(line)lines.push(line);lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight))}
function stopAudition(){audio.pause();playButton.textContent="▶ Прослушать выделение";cancelAnimationFrame(raf);if(audio.src&&Number.isFinite(audio.duration))audio.currentTime=clipStart;draw(0)}
playButton.addEventListener("click",async()=>{if(!audio.src||!Number.isFinite(audio.duration))return;if(!audio.paused){stopAudition();return}const clip=getClip();audio.currentTime=clip.start;try{await audio.play();playButton.textContent="Ⅱ Пауза";const tick=()=>{if(audio.paused)return;const elapsed=Math.max(0,audio.currentTime-clipStart);draw(elapsed);if(audio.currentTime>=clipEnd){stopAudition();return}raf=requestAnimationFrame(tick)};tick()}catch{setStatus("Не удалось воспроизвести песню.")}});
audio.addEventListener("timeupdate",()=>{drawWave();if(!audio.paused&&audio.currentTime>=clipEnd)stopAudition()});
audio.addEventListener("ended",()=>{playButton.textContent="▶ Прослушать выделение";cancelAnimationFrame(raf);draw(0)});
function animate(){const elapsed=Math.min((performance.now()-startedAt)/1000,getClip().duration);draw(elapsed);if(recording&&elapsed>=getClip().duration){finishRecording();return}raf=requestAnimationFrame(animate)}
function ensureRecordingAudioGraph(){if(!audioContext)audioContext=new(window.AudioContext||window.webkitAudioContext)();if(!sourceNode){sourceNode=audioContext.createMediaElementSource(audio);sourceNode.connect(audioContext.destination)}}
async function startRecording(){if(!cover||!audio.src||!Number.isFinite(audio.duration))return;const clip=getClip();if(clip.duration<=0||clip.duration>DURATION){setStatus("Выбери отрывок длительностью не более 25 секунд.");return}
const stream=canvas.captureStream(30);
try{ensureRecordingAudioGraph();destination=audioContext.createMediaStreamDestination();sourceNode.connect(destination);destination.stream.getAudioTracks().forEach(track=>stream.addTrack(track));}catch(e){setStatus("Не удалось подготовить звук для записи: "+e.message);stream.getTracks().forEach(x=>x.stop());return}
if(!window.MediaRecorder){setStatus("Этот браузер не поддерживает запись видео. Открой страницу в Chrome.");stream.getTracks().forEach(x=>x.stop());return}
const mime=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(x=>MediaRecorder.isTypeSupported(x));if(!mime){setStatus("Этот браузер не поддерживает экспорт WebM. Открой страницу в Chrome.");stream.getTracks().forEach(x=>x.stop());return}
const chunks=[];recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>{const blob=new Blob(chunks,{type:mime});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="menya-ptitsy-rvut-iznutri-tiktok.webm";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);stream.getTracks().forEach(x=>x.stop());if(destination){sourceNode.disconnect(destination);destination=null}setStatus("Готово. Видео сохранено в загрузки. Для MP4 открой его в CapCut и экспортируй.");recordButton.disabled=false;recordButton.textContent="● Создать видео";recording=false;stopAudition()};
await document.fonts.ready;await Promise.all(["intro","middle","title"].map(prefix=>document.fonts.load(getTextStyle(prefix).font)));audio.currentTime=clip.start;await audioContext.resume();await audio.play();recorder.start(250);recording=true;startedAt=performance.now();recordButton.disabled=true;recordButton.textContent="Записываю…";setStatus("Идёт запись выбранного фрагмента. Не закрывай страницу.");animate()}
function finishRecording(){if(!recording)return;recording=false;audio.pause();if(recorder&&recorder.state!=="inactive")recorder.stop()}
recordButton.addEventListener("click",()=>{startRecording()});
window.addEventListener("beforeunload",()=>{if(coverUrl)URL.revokeObjectURL(coverUrl);if(audioUrl)URL.revokeObjectURL(audioUrl)});
document.fonts.ready.then(()=>refreshCaptionPreview()).catch(()=>draw(0));
draw(0);
requestAnimationFrame(previewAnimationLoop);
})();
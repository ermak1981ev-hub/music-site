(() => {
"use strict";
const canvas=document.querySelector("#preview"),ctx=canvas.getContext("2d");
const coverInput=document.querySelector("#cover-file"),audioInput=document.querySelector("#audio-file");
const playButton=document.querySelector("#play"),recordButton=document.querySelector("#record"),status=document.querySelector("#status");
const audio=new Audio();audio.preload="auto";let cover=null,coverUrl=null,audioUrl=null,raf=0,startedAt=0,recording=false;
const W=720,H=1280,DURATION=25;
const $=id=>document.getElementById(id);
const reducedMotion=window.matchMedia("(prefers-reduced-motion: reduce)").matches;
function setStatus(s){status.textContent=s}
function ready(){recordButton.disabled=!(cover&&audio.src)}
function loadImage(file){if(coverUrl)URL.revokeObjectURL(coverUrl);coverUrl=URL.createObjectURL(file);const img=new Image();img.onload=()=>{cover=img;ready();draw(0);$("cover-name").textContent=file.name};img.onerror=()=>setStatus("Не удалось открыть изображение.");img.src=coverUrl}
coverInput.addEventListener("change",()=>{if(coverInput.files[0])loadImage(coverInput.files[0])});
audioInput.addEventListener("change",()=>{const f=audioInput.files[0];if(!f)return;if(audioUrl)URL.revokeObjectURL(audioUrl);audioUrl=URL.createObjectURL(f);audio.src=audioUrl;audio.load();$("audio-name").textContent=f.name;audio.onloadedmetadata=()=>{$("duration").textContent="Песня: "+formatTime(audio.duration)+" · ролик: 25 сек";ready()};audio.onerror=()=>setStatus("Браузер не смог прочитать этот аудиофайл.")});
function formatTime(s){if(!Number.isFinite(s))return"—";return Math.floor(s/60)+":"+String(Math.floor(s%60)).padStart(2,"0")}
function bird(x,y,scale,angle,alpha=1){ctx.save();ctx.translate(x,y);ctx.rotate(angle);ctx.scale(scale,scale);ctx.globalAlpha=alpha;ctx.strokeStyle="#111827";ctx.lineWidth=5;ctx.lineCap="round";ctx.beginPath();ctx.moveTo(-25,0);ctx.quadraticCurveTo(-8,-19,0,-2);ctx.quadraticCurveTo(10,-20,26,-1);ctx.stroke();ctx.restore()}
function draw(t){ctx.clearRect(0,0,W,H);const grad=ctx.createLinearGradient(0,0,0,H);grad.addColorStop(0,"#0a1325");grad.addColorStop(1,"#1c2638");ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);
if(cover){const zoom=1.02+Math.min(t/25,.04),iw=cover.width*zoom,ih=cover.height*zoom,scale=Math.max(W/iw,H/ih),dw=iw*scale,dh=ih*scale;ctx.save();ctx.globalAlpha=.92;ctx.drawImage(cover,(W-dw)/2,(H-dh)/2,dw,dh);ctx.restore();ctx.fillStyle="rgba(4,10,22,.34)";ctx.fillRect(0,0,W,H)}
else{ctx.fillStyle="#ccecff";ctx.font="700 48px Arial";ctx.textAlign="center";ctx.fillText("ЗАГРУЗИ ОБЛОЖКУ",W/2,H/2)}
const progress=t/DURATION;for(let i=0;i<15;i++){const phase=(t*(reducedMotion?0:28)+i*83)% (H+160);const x=55+(i*137)%610+Math.sin(t*.6+i)*35;bird(x,H-phase,0.35+(i%4)*.12,Math.sin(t+i)*.16,.25+(i%3)*.12)}
const intro=$("intro-text").value,middle=$("middle-text").value,title=$("title-text").value;ctx.textAlign="center";ctx.shadowColor="#000";ctx.shadowBlur=18;
if(t<3.5){ctx.fillStyle="#fff";ctx.font="600 34px Arial";wrap(intro,W/2,H-300,590,44)}
else if(t<18){ctx.fillStyle="#fff";ctx.font="700 37px Arial";wrap(middle,W/2,H-245,590,48)}
else{ctx.fillStyle="#e7ffff";ctx.font="800 39px Arial";wrap(title,W/2,H-270,600,52);ctx.fillStyle="#c4e8ed";ctx.font="500 20px Arial";ctx.fillText("МУЗЫКАЛЬНАЯ ВОЛНА",W/2,H-145)}
ctx.shadowBlur=0;ctx.fillStyle="#ffffffaa";ctx.font="500 16px Arial";ctx.fillText("9:16  ·  "+formatTime(t)+" / 0:25",W/2,54)}
function wrap(text,x,y,maxWidth,lineHeight){const words=text.trim().split(/\s+/);let line="",lines=[];for(const word of words){const test=line?line+" "+word:word;if(ctx.measureText(test).width>maxWidth&&line){lines.push(line);line=word}else line=test}if(line)lines.push(line);lines.forEach((l,i)=>ctx.fillText(l,x,y+i*lineHeight))}
function animate(){const t=recording?Math.min((performance.now()-startedAt)/1000,DURATION):0;draw(t);if(recording&&t>=DURATION){finishRecording();return}raf=requestAnimationFrame(animate)}
function stopPreview(){cancelAnimationFrame(raf);audio.pause();audio.currentTime=0;draw(0);playButton.textContent="▶ Прослушать"}
playButton.addEventListener("click",async()=>{if(!audio.src)return;if(!audio.paused){audio.pause();playButton.textContent="▶ Прослушать";return}try{await audio.play();playButton.textContent="Ⅱ Пауза";const tick=()=>{if(audio.paused)return;draw(Math.min(audio.currentTime,DURATION));raf=requestAnimationFrame(tick)};tick()}catch{setStatus("Не удалось воспроизвести песню.")}});
audio.addEventListener("ended",()=>{playButton.textContent="▶ Прослушать";cancelAnimationFrame(raf);draw(0)});
async function startRecording(){if(!cover||!audio.src)return;const stream=canvas.captureStream(30);let audioContext,destination,source;try{audioContext=new(window.AudioContext||window.webkitAudioContext)();destination=audioContext.createMediaStreamDestination();source=audioContext.createMediaElementSource(audio);source.connect(destination);source.connect(audioContext.destination);destination.stream.getAudioTracks().forEach(track=>stream.addTrack(track));}catch(e){setStatus("Не удалось подготовить звук для записи: "+e.message);return}
const mime=["video/webm;codecs=vp9,opus","video/webm;codecs=vp8,opus","video/webm"].find(x=>MediaRecorder.isTypeSupported(x));if(!mime){setStatus("Этот браузер не поддерживает экспорт WebM. Открой страницу в Chrome.");stream.getTracks().forEach(x=>x.stop());return}
const chunks=[],recorder=new MediaRecorder(stream,{mimeType:mime,videoBitsPerSecond:6000000});recorder.ondataavailable=e=>{if(e.data.size)chunks.push(e.data)};recorder.onstop=()=>{const blob=new Blob(chunks,{type:mime});const url=URL.createObjectURL(blob),a=document.createElement("a");a.href=url;a.download="menya-ptitsy-rvut-iznutri-tiktok.webm";a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);stream.getTracks().forEach(x=>x.stop());audioContext.close();setStatus("Готово. Видео сохранено в загрузки. Для MP4 открой его в CapCut и экспортируй.");recordButton.disabled=false;recordButton.textContent="● Создать видео";recording=false;stopPreview()};
audio.currentTime=0;await audioContext.resume();await audio.play();recorder.start(250);recording=true;startedAt=performance.now();recordButton.disabled=true;recordButton.textContent="Записываю…";setStatus("Идёт запись 25-секундного ролика. Не закрывай страницу.");animate()}
function finishRecording(){if(!recording)return;recording=false;audio.pause();const rec=window.currentRecorder;if(rec&&rec.state!=="inactive")rec.stop()}
recordButton.addEventListener("click",()=>{startRecording()});
const OriginalMediaRecorder=window.MediaRecorder;
const originalStart=startRecording;
window.addEventListener("beforeunload",()=>{if(coverUrl)URL.revokeObjectURL(coverUrl);if(audioUrl)URL.revokeObjectURL(audioUrl)});
draw(0);
})();
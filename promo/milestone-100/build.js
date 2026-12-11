const {chromium}=require('playwright');
const L={
 en:{dir:'ltr',big:'100+',t:'Players in Pi Oasis',s:'Thank you to everyone who joined the oasis.',f:'Built by a Pi Pioneer, for Pioneers'},
 ar:{dir:'rtl',big:'+100',t:'لاعب في واحة Pi',s:'شكراً لكل من انضم إلى الواحة.',f:'صُنع من بايونير لأجل البايونيرز'},
 fr:{dir:'ltr',big:'100+',t:'joueurs dans Pi Oasis',s:'Merci à tous ceux qui ont rejoint l’oasis.',f:'Créé par un Pionnier, pour les Pionniers'}};
const html=(l,w,h)=>`<html dir="${L[l].dir}"><body style="margin:0;width:${w}px;height:${h}px;position:relative;overflow:hidden;font-family:'DejaVu Sans',sans-serif;background:#0b1a2e">
<img src="bg.webp" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;filter:brightness(.55) saturate(1.2)">
<div style="position:absolute;inset:0;background:radial-gradient(circle at 50% 42%,rgba(255,200,60,.28),transparent 55%),linear-gradient(#0b1a2e99,#0b1a2ecc)"></div>
<div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#fff;padding:0 70px">
<img src="logo.png" style="width:${w*.2}px;border-radius:50%;box-shadow:0 0 60px #f5c542aa;margin-bottom:40px">
<div style="font-size:${w*.28}px;font-weight:800;line-height:1;background:linear-gradient(#fff3b0,#f5b800 60%,#b8860b);-webkit-background-clip:text;color:transparent;filter:drop-shadow(0 6px 24px #000a)">${L[l].big}</div>
<div style="font-size:${w*.06}px;font-weight:700;margin-top:24px">${L[l].t}</div>
<div style="font-size:${w*.034}px;opacity:.9;margin-top:36px;max-width:${w*.8}px;line-height:1.5">${L[l].s}</div>
<div style="font-size:${w*.028}px;color:#f5c542;margin-top:60px">${L[l].f}</div></div></body></html>`;
(async()=>{const b=await chromium.launch();for(const l of Object.keys(L))for(const [n,w,h] of [['',1080,1350],['-story',1080,1920]]){
 const p=await b.newPage({viewport:{width:w,height:h}});require('fs').writeFileSync('_t.html',html(l,w,h));await p.goto('file://'+process.cwd()+'/_t.html');await p.waitForTimeout(400);
 await p.screenshot({path:`${l}-100${n}.png`});await p.close();}
 await b.close();})();

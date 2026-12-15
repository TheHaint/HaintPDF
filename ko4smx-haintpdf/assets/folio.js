import * as pdf from './pdf.js';
pdf.GlobalWorkerOptions.workerSrc=new URL('./pdf.worker.js',import.meta.url).href;
const $=s=>document.getElementById(s),click=(id,f)=>$(id).onclick=f,{PDFDocument,degrees,rgb}=PDFLib;
let signedInput=false,src,reader,idx=0,total=0,z=1,v,marks=[],past=[],future=[],selected=-1,mode='select',dirty=false,edit,drag,locked=false;
const clamp=(x,max)=>Math.max(0,Math.min(x,max)),ctx=$('pad').getContext('2d');
async function run(fn){
 if(locked)return;locked=true;$('busy').hidden=false;
 try{await fn()}catch(e){console.error(e);alert('Could not process this PDF. Try an unlocked PDF.\n'+e.message)}
 finally{locked=false;$('busy').hidden=true}
}
function snapshot(){return {marks:marks.map(m=>({...m})),total,idx}}
function record(s=snapshot()){past.push(s);if(past.length>100)past.shift();future=[];dirty=true}
function restore(a,b){if(!a.length)return;b.push(snapshot());let old=idx;({marks,total,idx}=a.pop());dirty=true;old===idx?tool():run(()=>show(idx))}
click('undo',()=>restore(past,future));click('redo',()=>restore(future,past));
function tool(t='select',n=-1){
 mode=t;selected=n;
 for(const id of ['type','sign','digitalSign','append','save'])$(id).disabled=signedInput;
 if(signedInput){$('hint').textContent='Signature detected. Read only to preserve the original. Verify in Acrobat.';paint();return}
 for(const s of ['select','type','sign'])$(s).classList.toggle('active',s===t);
 $('layer').style.cursor=t==='select'?'default':'crosshair';
 $('hint').textContent=t==='type'?'Click where you want to write.':t==='sign'?'Click where you want your signature.':n<0?'Select Add text or Draw, then click on the page. Use Digitally sign for a certificate.':'Drag to move. ';
 if(n>=0)for(let [label,fn] of [['Edit',()=>dialog(marks[n],n)],['Remove',remove]]){
 let a=document.createElement('button');a.style.padding='2px 10px';a.textContent=label;a.onclick=fn;$('hint').append(a)}
 paint()
}
function remove(){if(selected<0)return;record();marks.splice(selected,1);tool()}
function paint(){
 $('undo').disabled=!past.length;$('redo').disabled=!future.length;
 $('num').value=idx+1;$('num').max=total;$('count').textContent='of '+total;$('prev').disabled=!idx;$('next').disabled=idx>=total-1;
 $('layer').replaceChildren();
 marks.forEach((m,n)=>{
 if(m.page!==idx)return;
 let a=document.createElement('div');a.className='mark'+(n===selected?' chosen':'');a.dataset.id=n;
 Object.assign(a.style,{left:m.x+'px',top:m.y+'px',width:m.w+'px',height:m.h+'px',fontSize:m.size+'px',lineHeight:'1.2',color:m.color});
 if(m.url){let im=new Image();im.src=m.url;a.append(im)}else a.textContent=m.text;
 $('layer').append(a)
 })
}
async function show(i,zoom=z){
 let pg=i<reader.numPages?await reader.getPage(i+1):null;
 let view=pg?pg.getViewport({scale:1}):{width:612,height:792,rotation:0,convertToPdfPoint:(x,y)=>[x,792-y]};
 const {width:w,height:h}=view;
 let factor=zoom||Math.min(1.5,($('desk').clientWidth-52)/w);
 factor=Math.max(.1,Math.min(factor,4));
 let q=Math.min(factor*2,Math.sqrt(14000000/(w*h)),8000/Math.max(w,h));
 let canvas=document.createElement('canvas');canvas.id='page';canvas.width=Math.ceil(w*q);canvas.height=Math.ceil(h*q);
 if(pg)await pg.render({canvas,viewport:pg.getViewport({scale:q})}).promise;
 $('page').replaceWith(canvas);v=view;idx=i;z=factor;
 $('paper').style.width=w*z+'px';$('paper').style.height=h*z+'px';
 Object.assign($('layer').style,{width:w+'px',height:h+'px',transform:'scale('+z+')'});
 $('scale').textContent=Math.round(z*100)+'%';$('desk').scrollTop=0;tool()
}
const discard=()=>!dirty||confirm('Discard unsaved changes?');
function load(file){if(!discard())return;run(async()=>{
 let bytes;if(file)bytes=new Uint8Array(await file.arrayBuffer());else{let d=await PDFDocument.create();d.addPage([612,792]);bytes=await d.save()}
 let doc=await pdf.getDocument({data:bytes.slice(),isEvalSupported:false,useSystemFonts:true,useWasm:false,enableXfa:false}).promise;
 signedInput=hasRange(bytes);let old=reader;reader=doc;src=bytes;total=reader.numPages;past=[];future=[];marks=[];dirty=false;
 $('name').textContent=file?file.name:'Untitled.pdf';document.body.className='';await show(0,0);old?.destroy()
})}
for(let id of ['choose','open'])click(id,()=>$('file').click());
$('file').onchange=e=>{if(e.target.files.length)load(e.target.files[0]);e.target.value=''};
for(let id of ['blank','fresh'])click(id,()=>load());
window.ondragover=e=>{e.preventDefault();document.body.classList.add('drop')};
window.ondragleave=()=>document.body.classList.remove('drop');
window.ondrop=e=>{e.preventDefault();window.ondragleave();if(document.querySelector("dialog[open]"))return;if(e.dataTransfer.files.length)load(e.dataTransfer.files[0])};
for(let s of ['select','type','sign'])click(s,()=>tool(s));
click('append',()=>run(async()=>{record();await show(total++)}));
click('prev',()=>run(()=>show(idx-1)));click('next',()=>run(()=>show(idx+1)));
$('num').onchange=()=>run(()=>show(clamp(Math.round(+$('num').value)-1,total-1)));
click('plus',()=>run(()=>show(idx,z*1.2)));click('minus',()=>run(()=>show(idx,z/1.2)));click('fit',()=>run(()=>show(idx,0)));
function point(e){let r=$('paper').getBoundingClientRect();return [(e.clientX-r.left)/z,(e.clientY-r.top)/z]}
$('layer').onpointerdown=e=>{
 if(e.button!==0)return;let [x,y]=point(e);
 if(mode!=='select'){dialog({x,y,page:idx,sig:mode==='sign'},-1);return}
 let n=Number(e.target.dataset.id);
 if(!Number.isInteger(n))return tool();
 let m=marks[n];drag={n,dx:x-m.x,dy:y-m.y,before:snapshot()};$('layer').setPointerCapture(e.pointerId);tool('select',n)
};
$('layer').onpointermove=e=>{if(!drag)return;let [x,y]=point(e),m=marks[drag.n];m.x=clamp(x-drag.dx,v.width-m.w);m.y=clamp(y-drag.dy,v.height-m.h);paint()};
$('layer').onlostpointercapture=()=>{if(!drag)return;let {n,before}=drag;drag=null;if(marks[n].x!==before.marks[n].x||marks[n].y!==before.marks[n].y){record(before);paint()}};
function clearPad(){ctx.clearRect(0,0,1000,360)}
click('clear',clearPad);click('cancel',()=>$('editor').close());
function dialog(m,n){
 edit={m:{...m},n};$('title').textContent=m.sig?'Draw your signature':'Write on the page';
 $('words').hidden=$('color').hidden=!!m.sig;$('ink').hidden=$('clear').hidden=!m.sig;
 $('units').textContent=m.sig?'Width (pt)':'Size (pt)';$('size').value=m.size||(m.sig?155:14);
 $('color').value=m.color||'#122643';$('entry').value=m.text||'';clearPad();
 if(m.url){let im=new Image();im.onload=()=>ctx.drawImage(im,m.left,m.top);im.src=m.url}
 $('editor').showModal();if(!m.sig)$('entry').focus()
}
let drawing=false;
function stroke(e,start){let r=$('pad').getBoundingClientRect(),x=(e.clientX-r.left)*1000/r.width,y=(e.clientY-r.top)*360/r.height;
 if(start){ctx.beginPath();ctx.moveTo(x,y);ctx.lineCap=ctx.lineJoin='round';ctx.strokeStyle='#112c60';ctx.lineWidth=5}
 ctx.lineTo(x,y);ctx.stroke()}
$('pad').onpointerdown=e=>{drawing=true;$('pad').setPointerCapture(e.pointerId);stroke(e,true)};
$('pad').onpointermove=e=>{if(drawing)stroke(e,false)};$('pad').onlostpointercapture=()=>drawing=false;
click('apply',()=>{
 let {m,n}=edit;m.size=+$('size').value;if(m.size<4||m.size>v.width)return alert('Choose a size between 4 and '+Math.floor(v.width)+' points.');
 if(m.sig){
 let data=ctx.getImageData(0,0,1000,360).data,l=1000,t=360,r=-1,b=-1;
 for(let i=0;i<360000;i++)if(data[4*i+3]){let x=i%1000,y=Math.floor(i/1000);l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y)}
 if(r-l<5)return alert('Draw your signature first.');
 let c=document.createElement('canvas');c.width=r-l+1;c.height=b-t+1;c.getContext('2d').drawImage($('pad'),-l,-t);
 m.left=l;m.top=t;m.url=c.toDataURL();m.w=m.size;m.h=m.w*c.height/c.width
 }else{
 m.text=$('entry').value.replaceAll('\t','    ');if(!m.text.trim())return alert('Enter some text.');
 m.color=$('color').value;let lines=m.text.split('\n');ctx.font=m.size+'px Arial';m.w=Math.ceil(Math.max(...lines.map(s=>ctx.measureText(s).width)))+1;m.h=lines.length*m.size*1.2
 }
 if(m.w>v.width||m.h>v.height)return alert('This is larger than the page. Reduce the size or add line breaks.');
 m.x=clamp(m.x,v.width-m.w);m.y=clamp(m.y,v.height-m.h);record();if(n<0)n=marks.length;marks[n]=m;$('editor').close();tool('select',n)
});
function hasRange(data){
 const dec=new TextDecoder('latin1');
 for(let i=0;i<data.length;i+=65536)if(/\/ByteRange\s*\[/.test(dec.decode(data.subarray(i,i+65664))))return true;
 return false;
}
async function editedBytes(){
 let d=await PDFDocument.load(src);
 while(d.getPageCount()<total)d.addPage([612,792]);
 let font=await d.embedFont('Helvetica');
 for(let m of marks){
 let p=d.getPage(m.page),view=m.page<reader.numPages?(await reader.getPage(m.page+1)).getViewport({scale:1}):{rotation:0,convertToPdfPoint:(x,y)=>[x,792-y]};
 let unit=view.userUnit||1;
 function at(offset){let [x,y]=view.convertToPdfPoint(m.x,m.y+offset);return {x,y,rotate:degrees(view.rotation)}}
 let url=m.url;
 if(!url){
 let lines=m.text.split('\n'),color=rgb(...m.color.slice(1).match(/../g).map(s=>parseInt(s,16)/255));
 try{lines.forEach(s=>font.encodeText(s))}catch{
 let c=document.createElement('canvas');c.width=m.w*3;c.height=Math.ceil(m.h*3);let a=c.getContext('2d');a.scale(3,3);a.font=m.size+'px Arial';a.fillStyle=m.color;lines.forEach((s,i)=>a.fillText(s,0,m.size*(.94+i*1.2)));url=c.toDataURL()
 }
 if(!url)lines.forEach((s,i)=>p.drawText(s,{...at(m.size*(.94+i*1.2)),font,size:m.size/unit,color}))
 }
 if(url)p.drawImage(await d.embedPng(url),{...at(m.h),width:m.w/unit,height:m.h/unit})
 }
 return d.save({updateFieldAppearances:false})
}
function save(){if(signedInput)return;run(async()=>{
 downloadFile(await editedBytes(),'application/pdf',$('name').textContent.replace(/\.pdf$/i,'')+'-edited.pdf');dirty=false
})}
click('save',save);
window.onbeforeunload=e=>{if(dirty){e.preventDefault();e.returnValue=''}};
window.onkeydown=e=>{
 if(!reader||locked||document.querySelector('dialog[open]')||e.target.tagName==='INPUT')return;
 if(e.metaKey||e.ctrlKey){let k=e.key.toLowerCase();if(['s','z','y'].includes(k)){e.preventDefault();$(k==='s'?'save':k==='y'||e.shiftKey?'redo':'undo').click()}return}
 if(e.key==='Escape')tool();if(e.key==='Delete'||e.key==='Backspace')remove();
 if(e.key==='ArrowRight')$('next').click();if(e.key==='ArrowLeft')$('prev').click()
};
const panel=$('digital');
let currentID=null,backupBytes=null,working=false;
function resetID(){
 currentID=null;backupBytes?.fill(0);backupBytes=null;
 for(const field of ['pwd','again','identity','person','reason'])$(field).value='';
 for(const field of ['finger','details','owner','notice','signInfo','trust'])$(field).textContent='';
 $('review').hidden=true;$('setup').hidden=false;$('proceed').disabled=false;
 $('dTitle').textContent='Digitally sign PDF';
}
function pickSource(){
 resetID();
 const create=$('source').value==='new';
 $('creating').hidden=$('repeat').hidden=!create;$('importLabel').hidden=create;
 $('pwd').autocomplete=create?'new-password':'off';
 $('proceed').textContent=create?'Create ID':'Review ID';
}
$('source').onchange=pickSource;
click('digitalSign',()=>{
 if(locked||signedInput)return;
 $('source').value='file';pickSource();panel.showModal();
});
panel.oncancel=e=>{if(working)e.preventDefault()};
panel.onclose=resetID;
click('leave',()=>{if(!working)panel.close()});
function downloadFile(bytes,type,name){
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([bytes],{type}));a.download=name;
 document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
click('getId',()=>{
 if(!backupBytes||working)return;
 downloadFile(backupBytes,'application/x-pkcs12','HaintPDF-private-ID.p12');
 $('notice').textContent='Check that your P12 file was saved before signing.';
 $('proceed').disabled=false;
});
click('proceed',async()=>{
 if(working||locked)return;
 working=true;
 const create=$('source').value==='new';
 for(const s of ['leave','proceed','source','identity','person','pwd','again','reason','getId'])$(s).disabled=true;
 $('notice').textContent=currentID?'Signing the complete document…':create?'Creating your digital ID…':'Checking the key and certificate…';
 let privateBytes;
 try{
  if(!window.signKit||!crypto.subtle)throw Error('Signing requires a current browser with Web Crypto.');
  if(currentID){
   const bytes=(!marks.length&&reader.numPages===total)?src.slice():await editedBytes();
   let result;
   try{result=await signKit.sign(bytes,currentID.signer,$('reason').value.trim())}
   catch{throw Error('Cannot sign this PDF. Try an unlocked, unsigned original. No signed copy was created.')}
   downloadFile(result,'application/pdf',$('name').textContent.replace(/\.pdf$/i,'')+'-signed.pdf');
   dirty=false;panel.close();tool();$('hint').textContent='Signed copy downloaded. The editor still shows your unsigned working copy.';
   return;
  }
  let pass=$('pwd').value;
  if(create){
   const name=$('person').value.trim();
   if(!name||/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/.test(name))throw Error('Enter your name.');
   if(pass.trim().length<14)throw Error('Choose a strong password of at least 14 characters.');
   if(pass!==$('again').value)throw Error('The passwords do not match.');
   privateBytes=await signKit.generate(name,pass);
  }else{
   const file=$('identity').files[0];
   if(!file||file.size>5*1024*1024)throw Error('Choose one PFX or P12 file up to 5 MB.');
   privateBytes=new Uint8Array(await file.arrayBuffer());
  }
  currentID=await signKit.unlock(privateBytes,pass);pass='';
  if(create)backupBytes=privateBytes;
  $('identity').value='';$('setup').hidden=true;$('review').hidden=false;$('backup').hidden=!create;
  $('dTitle').textContent='Review and sign';
  $('owner').textContent=currentID.name;$('details').textContent='Issued by '+currentID.issuer+'\nExpires '+currentID.expires;
  $('finger').textContent=currentID.fingerprint;
  $('trust').textContent=(currentID.self?'Self-issued ID. Recipients may see an unknown signer. ':'')+'The key matches this certificate. Issuer trust and revocation have not been checked.';
  $('signInfo').textContent='Sign all '+total+' page'+(total===1?'':'s')+' of '+$('name').textContent+' with SHA-256. View the signature in Acrobat’s Signatures panel. For a visible mark, use Draw before signing.';
  $('notice').textContent='';$('proceed').textContent='Sign & download';panel.scrollTop=0;
 }catch(e){$('notice').textContent=e.message||'Digital ID processing failed.'}
 finally{
  if(privateBytes!==backupBytes)privateBytes?.fill(0);
  $('pwd').value=$('again').value='';
  for(const s of ['leave','proceed','source','identity','person','pwd','again','reason','getId'])$(s).disabled=false;
  if(backupBytes&&!$('getId').hidden&&$('notice').textContent==='')$('proceed').disabled=true;
  working=false;
 }
});
window.addEventListener('pagehide',()=>{if(panel.open)panel.close();resetID()});

(()=>{
 const actionBar=el('div','editActions',`<button id="dimensions">画布尺寸</button><button id="loadImage">图片入层</button><button id="rectSelect" title="矩形选区 (M)">矩形选区</button><button id="freeSelect" title="自由套索 (L)">套索</button><input id="imageFile" type="file" accept="image/png,image/jpeg,image/webp" hidden>`)
 row.after(actionBar)
 const newSize=el('button','soft','＋ 自定义画布');newSize.id='customSize'
 $('albumIn').before(newSize)
 const dialog=el('dialog','sizeDialog',`<button class="close" aria-label="关闭">×</button><h2>画布尺寸</h2>
 <form><label>常用尺寸<select id="paper"><option value="">自定义</option><option value="1440,900">默认 · 1440 × 900</option><option value="1080,1080">头像 · 1080 × 1080</option><option value="1080,1920">竖版 · 1080 × 1920</option><option value="1920,1080">横版 · 1920 × 1080</option><option value="2048,2048">方形 · 2048 × 2048</option></select></label>
 <div class="line"><label>宽度（像素）<input id="cw" type="number" min="64" max="4096" required></label><button type="button" id="swapSize" title="交换宽高">⇄</button><label>高度（像素）<input id="ch" type="number" min="64" max="4096" required></label></div>
 <label id="resizeLabel">全部图层<select id="method"><option value="fit">等比适配，留白居中</option><option value="crop">保持原像素，居中扩边或裁切</option></select></label>
 <p>每边 64～4096 像素，总计不超过 4,194,304 像素。</p><p class="error" role="alert"></p><button class="primary">确定</button></form>`)
 document.body.append(dialog)
 const sizes=(w,h)=>{$('cw').value=w;$('ch').value=h}
 dialog.querySelector('.close').onclick=()=>dialog.close()
 $('paper').onchange=()=>{if($('paper').value)sizes(...$('paper').value.split(','))}
 $('cw').oninput=$('ch').oninput=()=>$('paper').value=''
 $('swapSize').onclick=()=>{sizes($('ch').value,$('cw').value);$('paper').value=''}
 function paper(create){
  if(pointer!==null)return
  dialog.querySelector('form').reset()
  dialog.querySelector('h2').textContent=create?'新建画布':'调整画布尺寸'
  $('resizeLabel').hidden=create;sizes(create?1440:canvas.width,create?900:canvas.height)
  const err=dialog.querySelector('.error');err.textContent=''
  dialog.querySelector('form').onsubmit=e=>{
   e.preventDefault()
   const w=+$('cw').value,h=+$('ch').value
   if(!paint.validSize(w,h)){err.textContent='画布过大，请减小宽度或高度。';return}
   const fit=$('method').value==='fit'
   if(!create&&!fit&&(w<canvas.width||h<canvas.height)&&!confirm('超出新画布的内容会被裁掉，继续吗？'))return
   if(create){openStudio('自定义画布',null,paint.blankDoc(w,h));window.guide?.desk('enter')}
   else paint.resize(w,h,fit)
   dialog.close()
  }
  dialog.showModal()
 }
 newSize.onclick=()=>paper(true);$('dimensions').onclick=()=>paper(false)
 $('loadImage').onclick=()=>{if(pointer===null)$('imageFile').click()}
 $('imageFile').onchange=async()=>{
  const input=$('imageFile'),file=input.files[0];input.value=''
  if(!file)return
  if(paint.snapshot().layers.length>=12)return alert('最多 12 层，请先合并或删除图层。')
  if(!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>32*1024**2)return alert('请选择不超过 32 MiB 的 PNG、JPEG 或 WebP。')
  const before=epoch,state=paint.snapshot(),url=URL.createObjectURL(file)
  try{
   const image=new Image();image.src=url;await image.decode()
   if(before!==epoch)return
   if(state!==paint.snapshot()||editing||pointer!==null)return alert('画布已变化，请重新选择图片。')
   paint.importImage(image,file.name.replace(/\.[^.]+$/,'').slice(0,20)||'图片')
  }catch{alert('无法导入图片，原画布未修改。')}
  finally{URL.revokeObjectURL(url)}
 }

 // Selection is previewed against the working stack. No layer changes until Apply.
 const bar=el('div','transformBar',`<strong id="editHint" role="status"></strong>
 <label>缩放 <input type="range" id="scaleArea" min="10" max="300" value="100"><output id="scaleText"></output></label>
 <label>旋转 <input type="range" id="turnArea" min="-180" max="180" value="0"><output id="turnText"></output></label>
 <button id="editAgain">重选</button><button id="editCancel">取消</button><button id="editOK" class="primary">应用</button>`)
 row.before(bar);bar.hidden=true
 const border=el('div','selectionBorder','<svg width="100%" height="100%"><path fill="none" stroke="white"/><path fill="none" stroke="#12666a" stroke-dasharray="6 4"/></svg>')
 viewport.append(border);border.hidden=true
 const outline=border.querySelector('svg')
 let editing=false,free=false,points=[],start=null,selection=null,dx=0,dy=0,ids=null,frame=0
 function decorate(){
  border.style.width=canvas.width+'px';border.style.height=canvas.height+'px'
  border.style.transform=canvas.style.transform
  for(const p of outline.children)p.setAttribute('vector-effect','non-scaling-stroke')
 }
 new MutationObserver(()=>{if(editing)decorate()}).observe(canvas,{attributes:true,attributeFilter:['style']})
 function reset(){
  cancelAnimationFrame(frame);frame=0;selection=null;points=[];start=null;ids=null;dx=dy=0
  $('scaleArea').value=100;$('turnArea').value=0
  $('editOK').disabled=$('scaleArea').disabled=$('turnArea').disabled=true
  $('editHint').textContent=free?'拖动套索，松开闭合':'拖动框选当前层'
  for(const p of outline.children)p.removeAttribute('d')
  viewport.style.cursor='crosshair';paint.draw();labels()
 }
 function begin(isFree){
  if(editing||pointer!==null||drag)return
  const d=paint.snapshot(),layer=d.layers[d.index]
  if(layer.locked||layer.alphaLock||!layer.visible||!layer.opacity)return alert('请先显示当前层，调高不透明度并解除两种锁定。')
  editing=true;free=isFree;studio.classList.add('editing')
  bar.hidden=border.hidden=false;side.inert=tools.inert=true
  reset();decorate()
 }
 function end(apply){
  if(!editing)return
  if(apply&&(!selection||ids!==null))return
  if(apply){cancelAnimationFrame(frame);preview()}
  if(apply&&selection.outside&&!confirm('变换后的选区部分超出画布，超出部分将被裁切。继续吗？'))return
  cancelAnimationFrame(frame);frame=0
  editing=false;studio.classList.remove('editing');bar.hidden=border.hidden=true
  side.inert=tools.inert=false;viewport.style.cursor=''
  if(apply&&(dx||dy||+$('turnArea').value||+$('scaleArea').value!==100))paint.commit(result())
  else paint.draw()
  ids=start=selection=null;points=[]
 }
 function labels(){
  $('scaleText').value=$('scaleArea').value+'%';$('turnText').value=$('turnArea').value+'°'
 }
 function pathData(){
  const [a,b]=points
  if(!a||!b)return ''
  return free?'M'+points.map(p=>p.join(' ')).join(' L')+' Z':'M'+a.join(' ')+' H'+b[0]+' V'+b[1]+' H'+a[0]+' Z'
 }
 function transform(){
  const {x,y}=selection
  return new DOMMatrix().translate(x+dx,y+dy).rotate(+$('turnArea').value).scale(+$('scaleArea').value/100).translate(-x,-y)
 }
 function result(){
  const {buffer,base,part}=selection,c=buffer.getContext('2d')
  c.clearRect(0,0,buffer.width,buffer.height);c.drawImage(base,0,0)
  c.save();c.setTransform(transform());c.drawImage(part,0,0);c.restore()
  return buffer
 }
 function preview(){
  frame=0
  if(!selection)return
  const m=transform()
  for(const p of outline.children)p.setAttribute('transform',m.toString())
  selection.outside=selection.corners.some(([x,y])=>{
   const q=m.transformPoint({x,y})
   return q.x<-.01||q.x>canvas.width+.01||q.y<-.01||q.y>canvas.height+.01
  })
  $('editHint').textContent=selection.outside?'超出画布会裁切':'拖动移动 · 方向键微调'
  if(dx||dy||+$('turnArea').value||+$('scaleArea').value!==100)paint.previewEdit(result())
  else paint.draw()
 }
 function schedule(){if(!frame)frame=requestAnimationFrame(preview)}
 function pick(){
  if(points.length<(free?3:2))return reset()
  const box=outline.firstChild.getBBox()
  if(box.width<1||box.height<1)return reset()
  const {x,y,width:w,height:h}=box
  const d=paint.snapshot(),original=d.layers[d.index].bitmap
  const make=()=>Object.assign(document.createElement('canvas'),{width:canvas.width,height:canvas.height})
  const part=make(),base=make(),buffer=make(),path=new Path2D(pathData())
  for(const [target,op] of [[part,'destination-in'],[base,'destination-out']]){
   const c=target.getContext('2d');c.drawImage(original,0,0)
   c.globalCompositeOperation=op;c.fill(path);c.globalCompositeOperation='source-over'
  }
  const bytes=part.getContext('2d').getImageData(0,0,canvas.width,canvas.height).data
  if(!bytes.some((v,i)=>i%4===3&&v)){reset();$('editHint').textContent='选区为空，请重选';return}
  selection={base,part,buffer,x:x+w/2,y:y+h/2,corners:[[x,y],[x+w,y],[x,y+h],[x+w,y+h]]}
  $('editOK').disabled=$('scaleArea').disabled=$('turnArea').disabled=false
  viewport.style.cursor='move';preview()
 }
 function plot(e){
  const p=point(e).map((v,i)=>Math.max(0,Math.min(i?canvas.height:canvas.width,Math.round(v))))
  if(free)points.push(p);else points[1]=p
  for(const line of outline.children){line.removeAttribute('transform');line.setAttribute('d',pathData())}
 }
 for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
  viewport.addEventListener(type,e=>{
   if(!editing)return
   e.stopImmediatePropagation()
   if(type==='pointerdown'&&ids===null&&e.button===0){
    ids=e.pointerId;viewport.setPointerCapture(ids)
    const [x,y]=point(e)
    if(document.activeElement instanceof HTMLInputElement)document.activeElement.blur()
    start=[x-dx,y-dy]
    if(!selection)points=[[Math.round(Math.min(canvas.width,Math.max(0,x))),Math.round(Math.min(canvas.height,Math.max(0,y)))]]
   }else if(ids===e.pointerId){
    if(type==='pointercancel'||type==='lostpointercapture'){ids=null;if(!selection)reset();return}
    if(selection){
     const [x,y]=point(e);dx=Math.round(x-start[0]);dy=Math.round(y-start[1]);schedule()
    }else plot(e)
    if(type==='pointerup'){ids=null;if(!selection)pick();else{cancelAnimationFrame(frame);preview()}}
   }
  },true)
 }
 $('scaleArea').oninput=$('turnArea').oninput=()=>{labels();schedule()}
 $('editAgain').onclick=reset;$('editCancel').onclick=()=>end(false);$('editOK').onclick=()=>end(true)
 $('rectSelect').onclick=()=>begin(false);$('freeSelect').onclick=()=>begin(true)
 window.addEventListener('keydown',e=>{
  if(studio.hidden||e.isComposing||document.querySelector('dialog[open]'))return
  if(!editing){
   if(!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.matches('input,select,textarea')&&['m','l'].includes(e.key.toLowerCase()))begin(e.key.toLowerCase()==='l')
   return
  }
  e.stopImmediatePropagation()
  if(e.key==='Escape'){e.preventDefault();end(false)}
  else if(e.key==='Enter'&&!e.target.matches('button')){e.preventDefault();end(true)}
  else if(e.ctrlKey||e.metaKey)e.preventDefault()
  else if(e.key==='Enter'&&e.target===$('editOK'))return
  else if(selection&&e.key.startsWith('Arrow')&&!e.target.matches('input')){
   e.preventDefault();const by=e.shiftKey?10:1
   dx+=by*((e.key==='ArrowRight')-(e.key==='ArrowLeft'))
   dy+=by*((e.key==='ArrowDown')-(e.key==='ArrowUp'));schedule()
  }
 },true)
})()

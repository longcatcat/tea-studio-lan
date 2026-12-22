// Layer bitmaps are immutable after commit. Undo shares all unchanged surfaces.
const paint=(()=>{
 let W=canvas.width,H=canvas.height,limit=12
 const make=(width=W,height=H)=>Object.assign(document.createElement('canvas'),{width,height})
 const g=c=>c.getContext('2d')
 const fresh=name=>({name,visible:true,locked:false,clip:false,alphaLock:false,blend:"source-over",opacity:100,bitmap:make()})
 let doc,stroke,frame=0,session,revision=0,stored=0,timer,serial=Promise.resolve()
 const ink=make(),preview=make()
 const active=()=>doc.layers[doc.index]
 const modes={'source-over':'正常',multiply:'正片叠底',screen:'滤色',overlay:'叠加',darken:'变暗',lighten:'变亮','soft-light':'柔光','hard-light':'强光','color-dodge':'颜色减淡','color-burn':'颜色加深',difference:'差值',exclusion:'排除'}
 const group=make(),opaque=make()
 let cachedMask=null
 const source=l=>stroke&&l===active()?preview:l.bitmap
 function composite(c,img,mode,opacity){
  c.save();c.globalAlpha=opacity/100;c.globalCompositeOperation=mode;c.drawImage(img,0,0);c.restore()
 }
 // Clipped siblings share the first non-clipped base. Apply its alpha once.
 function clipped(base,children){
  const c=g(group),mask=source(base)
  c.clearRect(0,0,W,H);c.drawImage(mask,0,0)
  if(children.every(l=>l.blend==='source-over')){
   for(const l of children)composite(c,source(l),'source-atop',l.opacity)
  }else{
   // Blend straight colours before restoring the base silhouette.
   if(cachedMask!==mask||mask===preview){
    const pixels=g(mask).getImageData(0,0,W,H)
    for(let k=3;k<pixels.data.length;k+=4)pixels.data[k]=255
    g(opaque).putImageData(pixels,0,0)
    cachedMask=mask
   }
   c.drawImage(opaque,0,0)
   for(const l of children)composite(c,source(l),l.blend,l.opacity)
   composite(c,mask,'destination-in',100)
  }
  return group
 }
 function render(c,layers,paper=true){
  c.clearRect(0,0,W,H)
  if(paper){c.fillStyle='#fff';c.fillRect(0,0,W,H)}
  for(let i=0;i<layers.length;){
   const base=layers[i++],children=[]
   while(i<layers.length&&layers[i].clip){
    if(layers[i].visible)children.push(layers[i])
    i++
   }
   if(!base.visible||!base.opacity)continue
   const img=children.length?clipped(base,children):source(base)
   composite(c,img,base.blend,base.opacity)
  }
 }
 function draw(){render(ctx,doc.layers)}
 function mergeReason(){
  const i=doc.index,a=active(),b=doc.layers[i-1]
  if(!b)return '已是最底层'
  if(a.locked||b.locked||a.alphaLock||b.alphaLock)return '请先解除两层的锁定'
  if(!a.visible||!b.visible)return '请先显示两层'
  if(b.clip&&!a.clip)return '下层是剪贴层，请先处理下层剪贴'
  return ''
 }
 function merge(){
  if(stroke||mergeReason())return
  const i=doc.index,layers=doc.layers.slice(),top=active(),lower=layers[i-1]
  const bitmap=make()
  let merged
  if(top.clip&&!lower.clip){
   g(bitmap).drawImage(clipped(lower,[top]),0,0)
   merged={...lower,bitmap}
  }else{
   render(g(bitmap),[{...lower,clip:false},{...top,clip:false}],false)
   merged={...lower,bitmap,opacity:100,blend:'source-over'}
  }
  layers.splice(i-1,2,merged)
  // Reject destructive backdrop-dependent merges that cannot be represented by one layer.
  const test=make()
  render(g(test),layers)
  const before=ctx.getImageData(0,0,W,H).data,after=g(test).getImageData(0,0,W,H).data
  for(let p=0;p<before.length;p++){
   if(Math.abs(before[p]-after[p])>2){
    alert('这两层的效果依赖其他图层，直接合并会改变画面。请先调整混合模式或剪贴关系。')
    return
   }
  }
  set({layers,index:i-1})
 }
 function renderStroke(){
  frame=0
  const c=g(preview)
  c.clearRect(0,0,W,H);c.drawImage(active().bitmap,0,0)
  c.save();c.globalCompositeOperation=stroke.erase?'destination-out':active().alphaLock?'source-atop':'source-over'
  c.globalAlpha=stroke.alpha;c.drawImage(ink,0,0);c.restore()
  draw()
 }
 function validSize(w,h){
  return Number.isInteger(w)&&Number.isInteger(h)&&w>=64&&h>=64&&w<=4096&&h<=4096&&w*h<=4194304
 }
 function syncDimensions(force=false){
  const {width,height}=doc.layers[0].bitmap
  if(!force&&width===W&&height===H)return
  W=width;H=height;cachedMask=null
  for(const surface of [canvas,ink,preview,group,opaque]){
   surface.width=W;surface.height=H
  }
  canvas.style.width=W+'px';canvas.style.height=H+'px'
  $('roomTag').textContent=(currentRoom?'房号 '+currentRoom:'单机')+' · '+W+' × '+H
  resetView()
 }
 function resize(w,h,fit){
  if(!validSize(w,h)||stroke||w===W&&h===H)return
  const ratio=fit?Math.min(w/W,h/H):1
  const dw=Math.round(W*ratio),dh=Math.round(H*ratio)
  const layers=doc.layers.map(l=>{
   const bitmap=make(w,h),c=g(bitmap)
   c.imageSmoothingQuality='high'
   c.drawImage(l.bitmap,Math.floor((w-dw)/2),Math.floor((h-dh)/2),dw,dh)
   return {...l,bitmap}
  })
  set({...doc,layers})
 }
 function importImage(image,name){
  if(stroke||doc.layers.length>=limit)throw Error()
  const l=fresh(name)
  const ratio=Math.min(1,W/image.width,H/image.height)
  const w=Math.max(1,Math.round(image.width*ratio)),h=Math.max(1,Math.round(image.height*ratio))
  const c=g(l.bitmap);c.imageSmoothingQuality='high'
  c.drawImage(image,Math.floor((W-w)/2),Math.floor((H-h)/2),w,h)
  const layers=doc.layers.slice(),index=doc.index+1
  layers.splice(index,0,l);set({layers,index})
 }
 function previewEdit(bitmap){
  const layers=doc.layers.slice()
  layers[doc.index]={...active(),bitmap}
  render(ctx,layers)
 }
 function update(){
  $('undo').disabled=!historyList.length;$('redo').disabled=!future.length
 }
 function change(){
  dirty=true;revision++;update()
  if($('info').textContent!=='有未保存的修改'){
   $('info').textContent='有未保存的修改';window.guide?.desk('edit')
  }
  status('等待自动保存')
  clearTimeout(timer);timer=setTimeout(flush,1100)
 }
 function set(next){
  if(next.layers[0].clip)next.layers[0]={...next.layers[0],clip:false}
  historyList.push(doc)
  while(historyList.length>16||historyList.length>1&&new Set(historyList.flatMap(state=>state.layers.map(l=>l.bitmap))).size>22)historyList.shift()
  future=[];doc=next;syncDimensions();draw();panel();change()
 }
 function replace(part){
  const layers=doc.layers.slice()
  layers[doc.index]={...active(),...part}
  set({...doc,layers})
 }
 function step(from,to){
  if(stroke||!from.length)return
  to.push(doc);doc=from.pop();syncDimensions();draw();panel();change()
 }
 $('undo').onclick=()=>step(historyList,future)
 $('redo').onclick=()=>step(future,historyList)
 $('clear').lastChild.textContent='清层'
 $('clear').title='仅清空当前图层'
 $('clear').onclick=()=>{
  if(writable()&&confirm('清空当前图层？其他图层不受影响。'))replace({bitmap:make()})
 }
 function writable(){
  if(stroke)return false
  if(active().locked||!active().visible){
   $('layerAlert').textContent=active().locked?'当前层已锁定':'当前层已隐藏'
   return false
  }
  return true
 }
 // Four-connected region. Sample from an immutable source and composite once.
 function fillAt(e){
  const [x,y]=point(e).map(Math.floor)
  if(x<0||y<0||x>=W||y>=H)return
  const ref=$('fillVisible').checked?ctx:g(active().bitmap)
  const src=ref.getImageData(0,0,W,H).data,seed=y*W+x
  const tolerance=+$('tolerance').value
  const [r,gc,b]=$('color').value.slice(1).match(/../g).map(h=>parseInt(h,16))
  const mask=g(ink).createImageData(W,H),dst=mask.data
  const visited=new Uint8Array(W*H),queue=new Uint32Array(W*H)
  let front=0,end=0
  function test(p){
   if(visited[p])return
   visited[p]=1
   const i=p*4,k=seed*4
   for(let j=0;j<4;j++)if(Math.abs(src[i+j]-src[k+j])>tolerance)return
   dst[i]=r;dst[i+1]=gc;dst[i+2]=b;dst[i+3]=255
   queue[end++]=p
  }
  test(seed)
  while(front<end){
   const p=queue[front++]
   if(p%W)test(p-1)
   if(p%W<W-1)test(p+1)
   if(p>=W)test(p-W)
   if(p<W*(H-1))test(p+W)
  }
  g(ink).putImageData(mask,0,0)
  const bitmap=make(),c=g(bitmap)
  c.drawImage(active().bitmap,0,0)
  if(active().alphaLock)c.globalCompositeOperation='source-atop'
  c.globalAlpha=+$('flow').value/100;c.drawImage(ink,0,0)
  replace({bitmap})
 }


 canvas.onpointerdown=e=>{
  if(stroke||e.button!==0)return
  if(picking){sample(e);fromColor();return}
  if(!writable())return
  if(bucketMode){fillAt(e);return}
  if(active().alphaLock&&erasing){$('layerAlert').textContent='请先解除透明像素锁定';return}
  canvas.setPointerCapture(e.pointerId);pointer=e.pointerId
  if(active().alphaLock)$('layerAlert').textContent=''
  const [x,y]=point(e),c=g(ink)
  // A single opaque mask prevents repeated samples from darkening one stroke.
  stroke={x,y,size:+$('size').value,pen:e.pointerType==='pen'&&$('pressure').checked,min:+$('minPen').value/100,alpha:+$('flow').value/100,erase:erasing,lag:+$('smooth').value/100}
  c.clearRect(0,0,W,H);c.lineWidth=+$('size').value;c.lineCap='round'
  c.strokeStyle=c.fillStyle=$('color').value
  if(!stroke.pen)$('penRead').value=e.pointerType==='pen'?'固定粗细':e.pointerType==='mouse'?'鼠标':'触摸'
  stroke.radius=penWidth(e,stroke)/2;dab(c,x,y,stroke.radius);renderStroke()
 }
 function penWidth(e,s){
  if(!s.pen)return s.size
  const force=Math.max(0,Math.min(1,e.pressure))
  $('penRead').value='笔压 '+Math.round(force*100)+'%'
  return Math.max(.4,s.size*(s.min+(1-s.min)*force))
 }
 function dab(c,x,y,r){
  c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
 }
 function line(e,end=false){
  const [x,y]=point(e),s=stroke
  const dx=x-s.x,dy=y-s.y
  const weight=end?1:1-s.lag*.92/(1+Math.hypot(dx,dy)/85)
  const c=g(ink),x0=s.x,y0=s.y
  s.x+=dx*weight;s.y+=dy*weight
  if(!s.pen){
   c.beginPath();c.moveTo(x0,y0);c.lineTo(s.x,s.y);c.stroke();return
  }
  // Ignore the zero pressure reported at lift-off. Join consecutive discs with a tapered strip.
  const r0=s.radius,r1=end?r0:penWidth(e,s)/2
  const a=Math.atan2(s.y-y0,s.x-x0),nx=-Math.sin(a),ny=Math.cos(a)
  c.beginPath();c.moveTo(x0+nx*r0,y0+ny*r0);c.lineTo(s.x+nx*r1,s.y+ny*r1)
  c.lineTo(s.x-nx*r1,s.y-ny*r1);c.lineTo(x0-nx*r0,y0-ny*r0);c.closePath();c.fill()
  dab(c,s.x,s.y,r1);s.radius=r1
 }
 canvas.onpointermove=e=>{
  if(pointer!==e.pointerId||!stroke)return
  const samples=e.getCoalescedEvents?.()
  for(const p of samples?.length?samples:[e])line(p)
  if(!frame)frame=requestAnimationFrame(renderStroke)
 }
 function finish(e){
  if(!stroke||e.pointerId!==pointer)return
  if(e.type==='pointerup')line(e,true)
  cancelAnimationFrame(frame);renderStroke()
  const bitmap=make();g(bitmap).drawImage(preview,0,0)
  pointer=null;stroke=null;replace({bitmap})
 }
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=finish
 const cursor=makeArtCursor(viewport,canvas,()=>{
  if(moving||picking||studio.hidden||studio.classList.contains('editing'))return null
  if(!stroke&&bucketMode)return {kind:'fill',color:$('color').value}
  return {kind:(stroke?.erase??erasing)?'erase':'pen',matrix,centered:true,
   size:stroke?stroke.radius*2:+$('size').value,tip:stroke&&{x:stroke.x,y:stroke.y}}
 })
 $('size').addEventListener('input',cursor.refresh)
 preciseColor($('color'))
 const resetNavigation=canvasNavigation({
  root:viewport,area:viewport,board:canvas,cursor,
  ready:()=>!studio.hidden&&!studio.classList.contains('editing')&&!drag,
  ignore:()=>false,pan:()=>moving,penOnly:()=>false,strokeId:()=>pointer,tapOnly:()=>picking||bucketMode,
  cancelStroke:()=>{
   cancelAnimationFrame(frame);frame=0;stroke=null;pointer=null;draw()
  },
  read:deskView,apply:applyDeskView
 })
 new MutationObserver(()=>{if(studio.hidden)resetNavigation()}).observe(studio,{attributes:true,attributeFilter:['hidden']})

 const controls=el('div','layerControls',`
 <label>笔刷不透明度 <output id="flowVal"></output><input type="range" min="1" max="100" value="100" id="flow"></label>
 <label>线条防抖 <output id="smoothVal"></output><input type="range" min="0" max="100" value="35" id="smooth"></label>
 <div class="pressureLine"><label><input type="checkbox" id="pressure" checked> 笔压控粗细</label><output id="penRead">等待用笔</output></div>
 <label id="minLabel">最小笔径 <output id="minPenVal"></output><input type="range" min="0" max="90" value="12" id="minPen"></label>
 <div class="layerHead"><strong>图层</strong><span id="count"></span><button id="addLayer">＋ 新建</button></div>
 <div class="composition"><select aria-label="图层混合模式" id="blend"></select><button id="mergeDown">向下合并</button></div>
 <div class="locks"><button id="clip" title="限制在下方底层轮廓内">剪贴蒙版</button><button id="alphaLock" title="只改颜色，保持现有透明度">锁透明像素</button></div>
 <div id="layerHelp"></div>
 <div id="stack"></div>
 <div class="layerOps"><button id="raise" title="上移">↑</button><button id="lower" title="下移">↓</button><button id="cloneLayer">复制</button><button id="renameLayer">改名</button><button id="deleteLayer">删除</button></div>
 <label>图层不透明度 <output id="alphaVal"></output><input id="alpha" type="range" min="0" max="100" value="100"></label>`)
 side.querySelector('details').before(controls)
 const mobile=el('dialog','layerDialog','<button class="close">完成</button><h3>笔刷与图层</h3>')
 document.body.append(mobile)
 const more=el('button','moreLayers','笔刷与图层')
 more.id='moreLayers';side.prepend(more)
 more.onclick=()=>{mobile.append(controls);mobile.showModal();panel()}
 mobile.querySelector('button').onclick=()=>mobile.close()
 mobile.onclose=()=>side.querySelector('details').before(controls)
 for(const id of ['flow','smooth','minPen']){
  $(id).oninput=()=>$(id+'Val').value=$(id).value+'%'
  $(id).oninput()
 }
 const options=el('div','','<label>容差 <input type="range" id="tolerance" min="0" max="255" value="12"><output id="tolValue">12</output></label><label><input type="checkbox" id="fillVisible"> 参考可见层</label>')
 options.id='fillOptions';options.hidden=true
 $('roomTag').after(options)
 const draftState=el('span','draftStatus','')
 draftState.id='draftStatus'
 footer.insertBefore(draftState,footer.querySelector('.zoom'))
 const status=text=>draftState.textContent=text
 for(const [value,name] of Object.entries(modes))$('blend').add(new Option(name,value))
 $('blend').onchange=()=>{if(!stroke&&!active().locked)replace({blend:$('blend').value})}
 $('mergeDown').onclick=merge
 for(const prop of ['clip','alphaLock']){
  $(prop).onclick=()=>{if(!stroke&&!active().locked)replace({[prop]:!active()[prop]})}
 }
 $('pressure').onchange=()=>{
  $('minLabel').hidden=!$('pressure').checked
  $('penRead').value=$('pressure').checked?'等待用笔':'固定粗细'
 }
 function syncOptions(a,i){
  $('blend').value=a.blend
  $('blend').disabled=$('alphaLock').disabled=a.locked
  $('clip').disabled=a.locked||i===0
  for(const prop of ['clip','alphaLock'])$(prop).setAttribute('aria-pressed',String(a[prop]))
  const reason=mergeReason()
  $('mergeDown').disabled=!!reason;$('mergeDown').title=reason||'合并到下一层，可撤销'
  $('clear').disabled=a.alphaLock||a.locked||!a.visible
  let base=i
  while(base>0&&doc.layers[base].clip)base--
  $('layerHelp').textContent=[a.clip?'剪贴至 '+doc.layers[base].name:'',a.alphaLock?'锁透明时不可擦除':''].filter(Boolean).join(' · ')
 }
 function panel(){
  const a=active(),i=doc.index,layers=doc.layers
  syncOptions(a,i);$('stack').replaceChildren()
  $('count').textContent=layers.length+'/'+limit
  $('alpha').value=a.opacity;$('alphaVal').value=a.opacity+'%'
  $('alpha').disabled=$('deleteLayer').disabled=a.locked
  $('deleteLayer').disabled=a.locked||layers.length===1
  $('raise').disabled=i===layers.length-1;$('lower').disabled=!i
  $('addLayer').disabled=$('cloneLayer').disabled=layers.length>=limit
  more.textContent='笔刷与图层 · '+(i+1)
  for(let j=layers.length-1;j>=0;j--){
   const l=layers[j]
   const box=el('div',j===i?'layerRow current':'layerRow','')
   function button(text,fn,title){
    const b=el('button','','');b.textContent=text;b.title=title
    b.onclick=()=>{if(!stroke)fn()};box.append(b);return b
   }
   const toggle=prop=>{
    const copy=layers.slice();copy[j]={...l,[prop]:!l[prop]};set({...doc,layers:copy})
   }
   button(l.visible?'显示':'隐藏',()=>toggle('visible'),'切换可见性')
   box.classList.toggle('clipped',l.clip);box.classList.toggle('protected',l.alphaLock)
   const select=button((l.clip?'↳ ':'')+(l.alphaLock?'◈ ':'')+l.name,()=>{doc={...doc,index:j};panel()},l.name+' · '+modes[l.blend]+' · '+l.opacity+'%')
   const thumbnail=document.createElement('canvas');thumbnail.width=48;thumbnail.height=30
   g(thumbnail).drawImage(l.bitmap,0,0,48,30);select.prepend(thumbnail)
   button(l.locked?'已锁':'锁定',()=>toggle('locked'),'切换锁定')
   $('stack').append(box)
  }
  const list=$('stack'),sel=list.querySelector('.current')
  const dy=sel.getBoundingClientRect().top-list.getBoundingClientRect().top
  if(dy<0||dy+sel.offsetHeight>list.clientHeight)list.scrollTop+=dy
  $('layerAlert').textContent=a.locked?'当前层已锁定':!a.visible?'当前层已隐藏':!a.opacity?'图层不透明度为 0':''
 }
 const flag=el('span','layerFlag','');flag.id='layerAlert';$('roomTag').after(flag)
 function insert(copy){
  if(stroke||doc.layers.length>=limit)return
  const layers=doc.layers.slice(),index=doc.index+1
  layers.splice(index,0,copy?{...active(),name:active().name.slice(0,14)+' 副本',locked:false}:fresh('图层 '+(layers.length+1)))
  set({layers,index})
 }
 $('addLayer').onclick=()=>insert(false);$('cloneLayer').onclick=()=>insert(true)
 $('renameLayer').onclick=()=>{
  if(stroke)return
  const name=prompt('图层名称',active().name)?.trim().slice(0,20)
  if(name&&name!==active().name)replace({name})
 }
 $('deleteLayer').onclick=()=>{
  if(stroke||active().locked||doc.layers.length===1||!confirm('删除当前图层？'))return
  const layers=doc.layers.slice();layers.splice(doc.index,1)
  set({layers,index:Math.min(doc.index,layers.length-1)})
 }
 function move(by){
  if(stroke)return
  const index=doc.index+by,layers=doc.layers.slice()
  if(!layers[index])return
  ;[layers[index],layers[doc.index]]=[layers[doc.index],layers[index]]
  set({layers,index})
 }
 $('raise').onclick=()=>move(1);$('lower').onclick=()=>move(-1)
 $('alpha').oninput=()=>{
  if(stroke||active().locked)return
  $('alphaVal').value=$('alpha').value+'%'
  const opacity=active().opacity;active().opacity=+$('alpha').value;draw();active().opacity=opacity
 }
 $('alpha').onchange=()=>{if(!stroke&&!active().locked)replace({opacity:+$('alpha').value})}

 // Drafts are private per local profile. Keep their storage separate from published room snapshots.
 let database
 function db(){
  if(!database)database=new Promise((ok,fail)=>{
   const r=indexedDB.open('tea-layer-drafts',1)
   r.onupgradeneeded=()=>r.result.createObjectStore('drafts',{keyPath:'id'}).createIndex('owner','owner')
   r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
  })
  return database
 }
 async function transaction(write,action){
  const d=await db()
  return new Promise((ok,fail)=>{
   const tx=d.transaction('drafts',write?'readwrite':'readonly')
   const req=action(tx.objectStore('drafts'))
   tx.oncomplete=()=>ok(req.result);tx.onabort=()=>fail(tx.error)
  })
 }
 const cache=new WeakMap()
 function png(bitmap){
  if(!cache.has(bitmap))cache.set(bitmap,new Promise((ok,fail)=>bitmap.toBlob(blob=>{
   if(blob)ok(blob);else{cache.delete(bitmap);fail(Error('PNG'))}
  })))
  return cache.get(bitmap)
 }
 async function decode(data,image){
  const width=data.width??1440,height=data.height??900
  if(!validSize(width,height))throw Error('size')
  if(!data.layers?.length){
   if(!image&&!data.image)return null
   if(!image){image=new Image();image.src=data.image;await image.decode()}
   const base={...fresh('原画'),bitmap:make(width,height)};g(base.bitmap).drawImage(image,0,0)
   return {layers:[base],index:0}
  }
  const layers=await Promise.all(data.layers.map(async({src,...props})=>{
   const bitmap=make(width,height),img=new Image(),blob=src instanceof Blob
   img.src=blob?URL.createObjectURL(src):src
   try{await img.decode();if(img.naturalWidth!==width||img.naturalHeight!==height)throw Error('dimensions');g(bitmap).drawImage(img,0,0)}
   finally{if(blob)URL.revokeObjectURL(img.src)}
   return {...props,bitmap,alphaLock:!!props.alphaLock,clip:!!props.clip,blend:Object.hasOwn(modes,props.blend)?props.blend:'source-over'}
  }))
  return {layers,index:data.index}
 }
 function flush(){
  clearTimeout(timer)
  if(!dirty||stored===revision||studio.hidden)return
  const id=session,rev=revision,state=doc
  const record={width:W,height:H,id,owner:prefix,key,name:$('title').value.trim()||'未命名',time:Date.now(),index:state.index,room:currentRoom}
  status('草稿保存中…')
  serial=serial.then(async()=>{
   if(session!==id||!dirty||rev!==revision)return
   record.layers=await Promise.all(state.layers.map(async({bitmap,...fields})=>({...fields,src:await png(bitmap)})))
   if(session!==id||!dirty||rev!==revision)return
   await transaction(true,s=>s.put(record))
   if(session===id&&dirty&&revision===rev){
    stored=rev;status('草稿已存 '+new Date().toTimeString().slice(0,5))
    $('info').textContent='本地草稿已保存，可从我的画册恢复。';window.guide?.desk('draft')
   }
  }).catch(()=>{if(session===id&&dirty){status('草稿保存失败');$('info').textContent='请手动保存到画册或导出 PNG。';window.guide?.desk('draftFail')}})
 }
 function pending(){return !studio.hidden&&(studio.classList.contains('editing')||!!stroke||dirty&&stored!==revision)}
 function leave(){
  if(stroke)return false
  if(pending()&&!confirm('最新修改尚未自动保存。离开会丢失这些修改，确定离开吗？')){flush();return false}
  clearTimeout(timer);session=null;cachedMask=null;historyList=[];future=[];doc=null
  return true
 }
 function blankDoc(w,h){
  if(!validSize(w,h))throw Error()
  return {layers:[{...fresh('图层 1'),bitmap:make(w,h)}],index:0}
 }
 function start(data,draftId){
  session=draftId||prefix+'draft-'+crypto.randomUUID()
  doc=data||blankDoc(1440,900)
  syncDimensions(true)
  revision=stored=0;dirty=!!draftId;historyList=[];future=[]
  status(draftId?'已恢复草稿':'自动保存已开')
  if(draftId){$('info').textContent='草稿已恢复，记得另存到画册。';window.guide?.desk('restored')}
  draw();panel();update()
 }
 document.addEventListener('visibilitychange',()=>{if(document.hidden)flush()})
 function save(room){
  if(stroke)return
  try{
   const dest=room?roomsKey+currentRoom:key
   const metadata=room?read(dest):{name:$('title').value.trim()||'未命名作品',date:new Date().toLocaleString('zh-CN')}
   if(!metadata)throw Error('Room')
   const layers=doc.layers.map(({bitmap,...rest})=>({...rest,src:bitmap.toDataURL()}))
   localStorage.setItem(dest,JSON.stringify({...metadata,width:W,height:H,layers,index:doc.index,image:canvas.toDataURL()}))
   clearTimeout(timer);dirty=false;stored=revision
   $('info').textContent=room?'已保存房间图层。':'已保存到个人画册。'
   window.guide?.desk(room?'shared':currentRoom?'copy':'saved')
   status('已手动保存')
   const old=session;session=prefix+'draft-'+crypto.randomUUID()
   serial=serial.then(()=>transaction(true,s=>s.delete(old))).catch(()=>{})
  }catch{
   $('info').textContent='保存失败，请导出 PNG。'
   window.guide?.desk('error')
   if(dirty)flush()
  }
 }
 $('save').onclick=()=>save(false)
 $('roomSave').onclick=()=>save(true)
 const drafts=el('div','draftList','')
 $('works').before(drafts)
 async function gallery(){
  const now=epoch,owner=prefix
  drafts.replaceChildren()
  try{
   await serial
   const list=await transaction(false,s=>s.index('owner').getAll(owner))
   if(now!==epoch)return
   if(!list.length)return
   if(!$('works').children.length)$('works').textContent=''
   drafts.append(el('strong','','自动保存的草稿'))
   for(const item of list.sort((a,b)=>b.time-a.time)){
    const node=el('div','draftItem','<span></span><button class="soft">恢复草稿</button><button>删除</button>')
    node.firstChild.textContent=item.name+(item.room?' · 房间 '+item.room+' 的个人副本':'')+' · '+item.layers.length+' 层 · '+new Date(item.time).toLocaleString('zh-CN')
    node.querySelector('button').onclick=async()=>{
     try{
      const recovered=await decode(item)
      if(epoch===now)openStudio(item.name,item.key,recovered,'',item.id)
     }catch{alert('无法读取该草稿，原记录已保留。')}
    }
    node.lastChild.onclick=async()=>{
     if(!confirm('删除这份本地草稿？'))return
     try{await transaction(true,s=>s.delete(item.id));if(now===epoch)gallery()}
     catch{alert('未能删除草稿。')}
    }
    drafts.append(node)
   }
  }catch{if(epoch===now)drafts.textContent='本地草稿库不可用，请手动保存或导出。'}
 }
 return {validSize,resize,blankDoc,importImage,previewEdit,draw,commit:bitmap=>replace({bitmap}),modes,change,decode,gallery,start,pending,leave,png,snapshot:()=>doc}
})()


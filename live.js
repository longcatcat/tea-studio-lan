// Local-only rooms. A room generation isolates reused six-digit codes.
// Each member writes only their own layers, including approved eraser requests.
const collab=(()=>{
 const lan=window.teaLAN
 let community
 const root=el('section','liveRoom',`
 <div class="liveHead"><button id="exitLive">← 大厅</button><strong id="liveName"></strong><span id="liveNumber"></span><button id="livePause" hidden>暂停社员绘画</button><span id="liveRole"></span><button id="lvWatch" class="soft">切换旁观</button><button id="secondTab" class="soft">另开窗口</button><button id="livePNG">导出 PNG</button><button class="primary" id="liveCopy">复制到工作台</button></div>
 <div class="liveWork">
 <div class="liveBrush"><button class="selected" id="livePen">画笔</button><button id="liveErase">橡皮</button>
 <input aria-label="颜色" type="color" id="liveColor" value="#314457"><span id="liveSwatches"></span>
 <label>粗细 <input type="range" id="liveSize" min="1" max="90" value="8"> <output id="livePx">8 px</output></label>
 <button id="liveUndo">撤销</button><button id="liveRedo">重做</button><button id="liveClear">清空本层</button></div>
 <div class="liveSurface"><div id="livePaper"><canvas id="liveCanvas" width="1440" height="900"></canvas><div id="pointers"></div></div></div>
 <div class="liveFoot"><span id="liveSave" role="status"></span><span>本机合绘 · 1440 × 900</span></div></div>
 <aside class="liveSide"><div class="liveCount"><strong>社员图层</strong><span id="online"></span></div>
 <div id="liveMembers"></div><small>每人最多 6 层 · 仅编辑自己的图层</small>
 <div class="liveChatTitle">房间聊天 <small>仅本次会话</small></div>
 <div id="messages" role="log"></div>
 <form id="chatForm"><input id="chatBox" placeholder="说点什么…" aria-label="房间消息" maxlength="300" autocomplete="off"><button class="primary">发送</button></form></aside>`)
 root.hidden=true;root.id='liveRoom';document.body.append(root)
 const board=$('liveCanvas'),out=board.getContext('2d'),W=board.width,H=board.height
 const surface=root.querySelector('.liveSurface')
 const paper=$('livePaper')
 const bar=el('div','liveOptions',`<label><input id="lvPressure" type="checkbox" checked> 笔压粗细</label><output id="lvForce">等待用笔</output>
 <label>防抖 <input id="lvSmooth" type="range" min="0" max="100" value="35"><output id="lvSmoothText">35%</output></label>
 <div class="lvView"><button id="lvMove">拖动</button><button id="lvOut" aria-label="缩小">−</button><output id="lvZoom"></output><button id="lvIn" aria-label="放大">＋</button><button id="lvLeft" title="左转十五度">↶</button><output id="lvAngle"></output><button id="lvRight" title="右转十五度">↷</button><button id="lvReset">复位</button></div>`)
 surface.before(bar)
 $('lvSmooth').oninput=()=>$('lvSmoothText').value=$('lvSmooth').value+'%'
 let zoom=1,angle=0,ox=0,oy=0,mat=new DOMMatrix(),pan=false,drag=null
 function adapt(){
  if(!state||!surface.clientWidth)return
  // Keep the same on-screen brush size when rotating.
  const k=Math.max(.01,Math.min((surface.clientWidth-24)/W,(surface.clientHeight-24)/H))*zoom
  const base=new DOMMatrix().rotate(angle).scale(k)
  const focus=events.focus()
  if(focus){const center=base.transformPoint(focus);ox=center.x;oy=center.y}
  const q=base.inverse().transformPoint({x:ox,y:oy})
  const off=base.transformPoint({x:Math.max(-W/2,Math.min(W/2,q.x)),y:Math.max(-H/2,Math.min(H/2,q.y))})
  ox=off.x;oy=off.y
  mat=new DOMMatrix().translate(surface.clientWidth/2+ox,surface.clientHeight/2+oy).multiply(base).translate(-W/2,-H/2)
  events.view({zoom,angle,x:q.x,y:q.y})
  paper.style.transform=mat.toString();mapDraw();showMode()
  $('lvZoom').value=Math.round(zoom*100)+'%';$('lvAngle').value=Math.round(angle)+'°'
  for(const p of state.people.values())if(p.pos)place(p,p.pos)
 }
 surface.append($('pointers'))
 function place(p,pos){
  p.pos=pos
  const {x,y}=mat.transformPoint({x:pos[0],y:pos[1]})
  p.marker.style.left=x+'px';p.marker.style.top=y+'px'
  p.marker.classList.toggle('flip',x>surface.clientWidth-130)
  p.marker.classList.toggle('up',y>surface.clientHeight-50)
 }
 function magnify(f,e){
  if(state.stroke||drag)return
  const next=Math.max(.25,Math.min(10,zoom*f)),a=next/zoom,r=surface.getBoundingClientRect()
  ox=ox*a+(e?e.clientX-r.x-r.width/2:0)*(1-a)
  oy=oy*a+(e?e.clientY-r.y-r.height/2:0)*(1-a)
  zoom=next;adapt()
 }
 function viewNow(){return {angle,zoom,x:ox,y:oy}}
 function applyView(v){zoom=v.zoom;angle=v.angle;ox=v.x;oy=v.y;adapt()}
 function turn(d){if(!state.stroke&&!drag)applyView(turnPaper(viewNow(),d))}
 function switchPan(on){
  if(state?.stroke)return
  pan=on;drag=null;showMode()
  $('lvMove').classList.toggle('selected',on)
  surface.classList.toggle('pan',on)
 }
 $('lvMove').onclick=()=>switchPan(!pan)
 $('lvLeft').onclick=()=>turn(-15);$('lvRight').onclick=()=>turn(15)
 $('lvIn').onclick=()=>magnify(1.25);$('lvOut').onclick=()=>magnify(.8)
 $('lvReset').onclick=()=>{if(!state.stroke){zoom=1;ox=oy=angle=0;drag=null;adapt()}}
 surface.onwheel=e=>{if(events.following()){e.preventDefault();return}if(e.ctrlKey||e.metaKey)return;e.preventDefault();magnify(Math.exp(-Math.max(-200,Math.min(200,e.deltaY*(e.deltaMode?18:1)))*.002),e)}
 for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
  surface.addEventListener(type,e=>{
   if(events.following()||sel||e.target===mini||!state||state.stroke||(!pan&&!drag&&!(e.button===1&&type==='pointerdown')))return
   e.stopImmediatePropagation()
   if(type==='pointerdown'&&!drag){
    artCursor.clear()
    e.preventDefault();surface.setPointerCapture(e.pointerId);drag={id:e.pointerId,x:e.clientX-ox,y:e.clientY-oy};post('hide')
   }else if(drag?.id===e.pointerId){
    if(type==='pointermove'){ox=e.clientX-drag.x;oy=e.clientY-drag.y;adapt()}
    else drag=null
   }
  },true)
 }
 new ResizeObserver(adapt).observe(surface)
 let state=null,dbPromise,erase=false
 function database(){
  if(!dbPromise)dbPromise=new Promise((ok,fail)=>{
   const r=indexedDB.open('hqw-live-v1',1)
   r.onupgradeneeded=()=>r.result.createObjectStore('art',{keyPath:['room','user']}).createIndex('byRoom','room')
   r.onsuccess=()=>ok(r.result);r.onerror=()=>fail(r.error)
  })
  return dbPromise
 }
 async function storeLayer(action,write=false){
  const db=await database()
  return new Promise((ok,fail)=>{
   const tx=db.transaction('art',write?'readwrite':'readonly')
   const request=action(tx.objectStore('art'))
   tx.oncomplete=()=>ok(request?.result);tx.onabort=()=>fail(tx.error)
  })
 }
 async function purge(room){
  if(!room.live)return
  await storeLayer(s=>{
   const r=s.index('byRoom').openKeyCursor(room.live)
   r.onsuccess=()=>{const cursor=r.result;if(cursor){s.delete(cursor.primaryKey);cursor.continue()}}
  },true)
  await archive(db=>db.delete(range(room.live)),true)
 }
 function ink(color){$('liveColor').value=color;if(special!=='fill')setTool(false)}
 function setTool(e){
  if(state?.stroke)return
  sharing?.stop()
  selectExtra('');switchPan(false);erase=e;showMode();$('livePen').classList.toggle('selected',!e);$('liveErase').classList.toggle('selected',e)
 }
 $('livePen').onclick=()=>{$('proShape').value='';setTool(false)};$('liveErase').onclick=()=>setTool(true)
 $('liveColor').oninput=()=>{if(special!=='fill')setTool(false)}
 preciseColor($('liveColor'))
 $('liveSize').oninput=()=>$('livePx').value=$('liveSize').value+' px'
 for(const color of ['#293451','#ee6881','#f4a33b','#26ad92','#4283ee','#915edf']){
  const b=el('button','','');b.style.background=color;b.title=color;b.onclick=()=>ink(color)
  $('liveSwatches').append(b)
 }
 const tint=id=>['#127575','#b53668','#5f4bb7','#2861b0','#a05028'][parseInt(id.slice(0,5),16)%5]
 function say(text,user){
  const box=el('div',user?'chatLine':'notice','')
  if(user){
   const b=el('b','','');b.textContent=user===me?'我':nick(user);b.style.color=tint(user);box.append(b)
  }
  box.append(document.createTextNode(text))
  const log=$('messages');log.append(box)
  if(log.childElementCount>150)log.firstChild.remove()
  log.scrollTop=log.scrollHeight
  if(user&&user!==me)community?.incoming()
 }
 const nick=id=>read(profiles+id)?.nick||state?.room.labels?.[id]||'社员'
 const make=()=>Object.assign(document.createElement('canvas'),{width:W,height:H})
 function member(id){
  const s=state
  if(!s.people.has(id)){
   const marker=el('div','peerCursor','');marker.textContent=nick(id);marker.hidden=true
   marker.style.setProperty('--peer',tint(id));$('pointers').append(marker)
   const first=fresh('图层 1')
   if(lan)first.layerId=firstLanLayer
   s.people.set(id,{id,marker,layers:[first],index:0,rev:0,time:0,watch:false})
  }
  return s.people.get(id)
 }
 function ordered(){
  return [...state.people.values()].sort((a,b)=>a.id<b.id?-1:1)
 }
 const own=el('div','ownLayers',`<div class="liveCount"><strong>我的图层</strong><button class="soft" id="lvAdd">＋ 新建</button></div>
 <div id="lvList"></div><div class="lvActions"><button id="lvUp">上移</button><button id="lvDown">下移</button><button id="lvRename">改名</button><button id="lvDelete">删除</button></div>`)
 root.querySelector('.liveChatTitle').before(own)
 const g=c=>c.getContext('2d')
 const group=make(),full=[0,0,W,H]
 // Avoid copying a full-size backing surface between every pair of clipped groups.
 const patch=Object.assign(document.createElement('canvas'),{width:192,height:192})
 // No rectangle means unknown coverage (e.g. merged pixels). Never cull those.
 const coverage=new WeakMap()
 function extend(bitmap,[x,y,u,v]){
  const r=coverage.get(bitmap)
  if(r){r[0]=Math.min(r[0],x);r[1]=Math.min(r[1],y);r[2]=Math.max(r[2],u);r[3]=Math.max(r[3],v)}
 }
 function intersects(bitmap,[x,y,u,v]){
  const r=coverage.get(bitmap)
  return !r||r[0]<u&&r[1]<v&&r[2]>x&&r[3]>y
 }
 function composite(c,img,mode,opacity,dx=0,dy=0){
  c.save();c.globalAlpha=opacity/100;c.globalCompositeOperation=mode
  c.drawImage(img,dx,dy);c.restore()
 }
 // Only the requested rectangle in this scratch canvas is valid after return.
 function clipped(base,children,rect=full){
  const mask=base.bitmap,[x,y,u,v]=rect,w=u-x,h=v-y
  const small=w<=patch.width&&h<=patch.height
  const c=g(small?patch:group)
  c.save()
  if(small)c.translate(-x,-y)
  c.beginPath();c.rect(x,y,w,h);c.clip()
  if(children.every(l=>l.blend==='source-over')){
   c.clearRect(x,y,w,h);c.drawImage(mask,0,0)
   for(const l of children)composite(c,l.bitmap,'source-atop',l.opacity)
  }else{
   // Blend straight colours, then restore the base silhouette exactly once.
   const pixels=g(mask).getImageData(x,y,w,h)
   for(let k=3;k<pixels.data.length;k+=4)pixels.data[k]=255
   // putImageData ignores the current transform.
   c.putImageData(pixels,small?0:x,small?0:y)
   for(const l of children)composite(c,l.bitmap,l.blend,l.opacity)
   composite(c,mask,'destination-in',100)
  }
  c.restore();return c.canvas
 }
 function compositeRoom(c,layers,rect=full){
  const [x,y,u,v]=rect
  c.save();c.beginPath();c.rect(x,y,u-x,v-y);c.clip()
  c.fillStyle='#fff';c.fillRect(x,y,u-x,v-y)
  for(let i=0;i<layers.length;){
   const base=layers[i++],children=[]
   while(i<layers.length&&layers[i].clip){
    if(layers[i].visible)children.push(layers[i])
    i++
   }
   if(!base.visible||!base.opacity||!intersects(base.bitmap,rect))continue
   const img=children.length?clipped(base,children,rect):base.bitmap
   composite(c,img,base.blend,base.opacity,img===patch?x:0,img===patch?y:0)
  }
  c.restore()
 }

 const tools=el('div','extraInk',`<button id="teamFill" title="填充当前层的连续同色区域 (G)">油漆桶</button><button id="teamPick" title="从合成画面取色 (I)">吸色器</button><label>笔触不透明度 <input id="penAlpha" type="range" min="1" max="100" value="100"><output id="penVal">100%</output></label>`)
 $('liveErase').after(tools)
 let special=''
 function selectExtra(name){
  if(state?.stroke)return
  if(name)sharing?.stop()
  special=name
  $('teamFill').classList.toggle('selected',name==='fill')
  $('teamPick').classList.toggle('selected',name==='pick')
  if(name){switchPan(false);$('livePen').classList.remove('selected');$('liveErase').classList.remove('selected')}
  board.style.cursor=name==='pick'?'copy':''
  showMode()
 }
 $('teamFill').onclick=()=>selectExtra('fill')
 $('teamPick').onclick=()=>selectExtra('pick')
 $('penAlpha').oninput=()=>$('penVal').value=$('penAlpha').value+'%'
 const fx=el('div','teamFx',`<label>层不透明度 <input id="layerAlpha" type="range" min="0" max="100"><output id="layerVal"></output></label><select aria-label="图层混合模式" id="teamBlend"></select><button id="teamClip">剪贴蒙版</button><small id="fxHint"></small>`)
 $('lvList').after(fx)
 for(const [v,n] of Object.entries(paint.modes))$('teamBlend').add(new Option(n,v))
 function canStyle(){
  const p=member(me),z=zone(me)
  if(!state.room.zones?.length)return true
  // Changing a base can also change the appearance of its clipped children.
  return !!z&&p.layers.slice(p.index).every(l=>l.lines.every(a=>same(a.clip,z)))
 }
 function updateStyle(){
  const l=mine(),locked=!allowed(me)||!canStyle()
  $('layerAlpha').value=l.opacity;$('layerVal').value=l.opacity+'%'
  $('teamBlend').value=l.blend
  $('teamClip').classList.toggle('selected',l.clip)
  $('teamClip').setAttribute('aria-pressed',String(l.clip))
  $('layerAlpha').disabled=$('teamBlend').disabled=locked
  $('teamClip').disabled=locked||member(me).index===0
  $('fxHint').textContent=locked&&allowed(me)?'含原区域笔迹，请新建顶层':l.clip?'已剪贴到下方底层':!l.opacity?'当前层完全透明':''
 }
 function styleChange(key,value){
  if(!writable()||!canStyle()||key==='clip'&&!member(me).index)return updateStyle()
  mine()[key]=value;persist()
 }
 $('layerAlpha').oninput=()=>$('layerVal').value=$('layerAlpha').value+'%'
 $('layerAlpha').onchange=()=>styleChange('opacity',+$('layerAlpha').value)
 $('teamBlend').onchange=()=>styleChange('blend',$('teamBlend').value)
 $('teamClip').onclick=()=>styleChange('clip',!mine().clip)
 const actions=el('div','coActions',`<select id="coBrush" aria-label="画笔预设"><option value="round">圆笔</option><option value="pencil">铅笔</option><option value="ink">勾线笔</option><option value="marker">马克笔</option><option value="air">喷枪</option></select><button id="coRect">矩形选区 M</button><button id="coLasso">套索 L</button><button id="coLock">锁透明像素</button><button id="coMerge">向下合并</button><small id="coTip"></small>`)
 const adjust=el('div','coActions',`<strong id="coTitle"></strong><label>宽 % <input id="coX" type="number" min="5" max="400"></label><label>高 % <input id="coY" type="number" min="5" max="400"></label><label>旋转 ° <input id="coR" type="number" min="-180" max="180"></label><button id="coFlip">水平翻转</button><button id="coV">垂直翻转</button><button id="coAgain">重选</button><button id="coCancel">取消</button><button class="primary" id="coOK">应用</button>`)
 adjust.hidden=true;bar.append(actions,adjust)
 const outline=el('canvas','coOutline','');outline.hidden=true;outline.width=W;outline.height=H;paper.append(outline)
 let sel=null
 const hint=t=>$('coTip').textContent=t
 function coUI(){
  const l=mine(),p=member(me),off=!allowed(me)
  for(const x of actions.querySelectorAll('button,select'))x.disabled=off
  $('proPaste').disabled=off||!copied
  $('proOpen').disabled=false
  $('proFill').disabled=$('proImport').disabled=$('proLoad').disabled=off
  $('coLock').classList.toggle('selected',l.alphaLock)
  $('coLock').setAttribute('aria-pressed',String(l.alphaLock))
  $('coMerge').disabled=off||!p.index||l.alphaLock
  $('coRect').disabled=$('coLasso').disabled=off||l.alphaLock||!l.visible||!l.opacity
  hint(l.alphaLock?'已锁透明 · 仅可改色':'')
  if(sel&&(!allowed(me)||sel.layer!==l||!same(sel.clip,zone(me))))stopSel()
 }
 const box=points=>{
  let x=W,y=H,u=0,v=0
  for(let i=0;i<points.length;i+=2){x=Math.min(x,points[i]);u=Math.max(u,points[i]);y=Math.min(y,points[i+1]);v=Math.max(v,points[i+1])}
  return [(x+u)/2,(y+v)/2,u-x,v-y]
 }
 function shape(points){
  const path=new Path2D()
  for(let i=0;i<points.length;i+=2)path.lineTo(points[i],points[i+1])
  path.closePath();return path
 }
 function matrix(op){
  const [x,y]=box(op.pts),[dx,dy,sx,sy,deg]=op.transform
  return new DOMMatrix().translate(x+dx,y+dy).rotate(deg).scale(sx,sy).translate(-x,-y)
 }
 function fits(op){
  const m=matrix(op),[x,y,w,h]=op.clip||[0,0,W,H]
  for(let i=0;i<op.pts.length;i+=2){
   const a=op.pts[i],b=op.pts[i+1],q=m.transformPoint({x:a,y:b})
   if(Math.min(a,q.x)<x-.001||Math.max(a,q.x)>x+w+.001||Math.min(b,q.y)<y-.001||Math.max(b,q.y)>y+h+.001)return false
  }
  return true
 }
 const piece=make()
 function transformPixels(c,op){
  const p=g(piece),path=shape(op.pts)
  p.clearRect(0,0,W,H);p.save();p.clip(path);p.drawImage(c.canvas,0,0);p.restore()
  c.save()
  if(op.clip){c.beginPath();c.rect(...op.clip);c.clip()}
  c.globalCompositeOperation='destination-out';c.fillStyle='#000';c.fill(path)
  c.setTransform(matrix(op));c.globalCompositeOperation='source-over';c.drawImage(piece,0,0);c.restore()
 }
 function previewSel(){
  const s=sel,c=g(outline)
  c.clearRect(0,0,W,H)
  if(!s)return
  const t=s.op,path=shape(t.pts)
  let valid=false
  if(s.ready){
   t.transform=[s.dx,s.dy,s.flip*+$('coX').value/100,s.vert*+$('coY').value/100,+$('coR').value]
   valid=adjustInputs.every(x=>x.value&&x.validity.valid)&&fits(t)
   s.preview=valid?makePreview(s):null
   render()
  }
  $('proCopy').disabled=$('proCut').disabled=!s.ready||!!s.drag
  $('coOK').disabled=!valid||!!s.drag
  $('coTitle').textContent=s.ready?(valid?'拖动移动':'超出边界或数值无效'):s.free?'圈选当前层':'拖动框选'
  c.save();if(s.ready&&t.transform.every(Number.isFinite))c.setTransform(matrix(t))
  c.lineWidth=3;c.strokeStyle='white';c.stroke(path);c.strokeStyle=s.ready&&!valid?'#e13462':'#007774';c.setLineDash([9,6]);c.stroke(path);c.restore()
 }
 const staging=make(),adjustInputs=['coX','coY','coR'].map(id=>$(id))
 function makePreview(s){
  const c=g(staging);c.clearRect(0,0,W,H);c.drawImage(s.layer.bitmap,0,0)
  transformPixels(c,s.op);return staging
 }
 function beginSel(free){
  if(sel||!writable()||mine().alphaLock||!mine().visible||!mine().opacity)return
  setTool(false)
  sel={layer:mine(),free,dx:0,dy:0,flip:1,vert:1,clip:zone(me),op:{pts:[],clip:zone(me)}}
  $('coX').value=$('coY').value=100;$('coR').value=0
  outline.hidden=false;actions.hidden=true;adjust.hidden=false;root.classList.add('coEditing')
  previewSel()
 }
 function stopSel(){
  if(!sel)return
  outline.hidden=true;sel=null;actions.hidden=false;adjust.hidden=true;root.classList.remove('coEditing')
  g(outline).clearRect(0,0,W,H)
  if(state)render()
 }
 $('coRect').onclick=()=>beginSel(false);$('coLasso').onclick=()=>beginSel(true)
 $('coCancel').onclick=stopSel
 $('coAgain').onclick=()=>{const f=sel.free;stopSel();beginSel(f)}
 $('coFlip').onclick=()=>{sel.flip*=-1;previewSel()}
 $('coV').onclick=()=>{sel.vert*=-1;previewSel()}
 for(const input of adjustInputs)input.oninput=previewSel
 $('coOK').onclick=()=>{
  if(!sel?.ready||sel.drag||!writable(true)||!same(zone(me),sel.clip))return
  previewSel();if($('coOK').disabled)return
  const op=sel.op;stopSel()
  if(String(op.transform)==='0,0,1,1,0')return
  const dirty=trace(mine(),op);mine().lines.push(op);mine().redo=[];persist(true,dirty)
 }
 function selectPointer(e){
  const s=sel
  if(!s||!state)return
  e.stopImmediatePropagation();e.preventDefault()
  const [x,y]=xy(e).map(Math.round),a=s.op.pts
  if(e.type==='pointerdown'){
   if(s.drag||e.button!==0)return
   board.setPointerCapture(e.pointerId)
   s.drag={x,y,id:e.pointerId,dx:s.dx,dy:s.dy}
   if(!s.ready)s.op.pts=[x,y]
  }else if(s.drag?.id===e.pointerId){
   if(e.type==='pointercancel'||e.type==='lostpointercapture'){stopSel();return}
   const d=s.drag
   if(s.ready){s.dx=d.dx+x-d.x;s.dy=d.dy+y-d.y}
   else if(s.free){if(a.length<20000&&(a.at(-2)!==x||a.at(-1)!==y))a.push(x,y)}
   else s.op.pts=[d.x,d.y,x,d.y,x,y,d.x,y]
   if(e.type==='pointerup'){
    s.drag=null
    if(!s.ready){
     const [, ,w,h]=box(s.op.pts)
     if(w<2||h<2||s.op.pts.length<6||!fits({...s.op,transform:[0,0,1,1,0]})){
      s.op.pts=[];previewSel();$('coTitle').textContent='请在本人区域内重选';return
     }
     s.ready=true
    }
   }
  }else return
  previewSel()
 }
 for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])board.addEventListener(type,selectPointer,true)
 // A merged bitmap is run-length encoded so replay has no dependency on other accounts.
 function runs(bitmap){
  const data=new Uint32Array(g(bitmap).getImageData(0,0,W,H).data.buffer)
  const buf=new Uint32Array(data.length*2)
  let n=0
  for(let i=0;i<data.length;){
   const start=i,color=data[i++]
   while(data[i]===color)i++
   buf[n++]=i-start;buf[n++]=color
  }
  const bytes=new Uint8Array(buf.buffer,0,n*4)
  let raw=''
  for(let i=0;i<bytes.length;i+=16384)raw+=String.fromCharCode(...bytes.subarray(i,i+16384))
  return btoa(raw)
 }
 function decodeRuns(encoded,c){
  if(typeof encoded!=='string'||encoded.length>14000000)throw Error()
  const bytes=atob(encoded)
  if(bytes.length%8)throw Error()
  const image=c?.createImageData(W,H),data=c&&new Uint32Array(image.data.buffer)
  const word=i=>bytes.charCodeAt(i)|bytes.charCodeAt(i+1)<<8|bytes.charCodeAt(i+2)<<16|bytes.charCodeAt(i+3)<<24
  let k=0
  for(let i=0;i<bytes.length;i+=8){
   const n=word(i)
   if(n<=0||k+n>W*H)throw Error()
   if(c)data.fill(word(i+4),k,k+n)
   k+=n
  }
  if(k!==W*H)throw Error()
  if(c)c.putImageData(image,0,0)
 }

 function canMerge(p){
  const i=p.index,a=p.layers[i],b=p.layers[i-1],z=zone(me)
  if(!b||a.alphaLock||b.alphaLock||!a.visible||!b.visible||b.clip||p.layers[i+1]?.clip)return false
  if(z&&[a,b].some(l=>l.lines.some(op=>!same(op.clip,z))))return false
  return a.clip||a.blend==='source-over'&&b.blend==='source-over'
 }
 $('coMerge').onclick=()=>{
  if(!writable())return
  const p=member(me),i=p.index,a=mine(),b=p.layers[i-1]
  if(!canMerge(p))return hint('请检查剪贴顺序、混合模式、分区与锁定')
  const layer=fresh(b.name),c=g(layer.bitmap)
  if(a.clip){
   c.drawImage(clipped(b,[a]),0,0);layer.opacity=b.opacity;layer.blend=b.blend
  }else{
   composite(c,b.bitmap,'source-over',b.opacity);composite(c,a.bitmap,'source-over',a.opacity)
  }
  coverage.delete(layer.bitmap)
  const op={raster:runs(layer.bitmap),clip:zone(me)}
  layer.lines=[op]
  // A private view filter must never change the shared merge decision.
  const stack=ordered().flatMap(u=>u.layers),idx=stack.indexOf(a)
  stack.splice(idx-1,2,layer)
  const test=make();compositeRoom(g(test),stack)
  const before=g(exportBoard()).getImageData(0,0,W,H).data,after=g(test).getImageData(0,0,W,H).data
  if(before.some((v,k)=>Math.abs(v-after[k])>1))return hint('合并会改变颜色，请调整图层后再试')
  layer.splitBack={b,a}
  p.layers.splice(i-1,2,layer);p.index--;persist()
 }
 function splitAllowed(p){
  const l=layer(p)
  return !l.alphaLock&&l.splitBack&&l.lines.length===1&&l.lines[0].raster&&p.layers.length<6&&editable(l.lines[0])
 }
 $('coLock').onclick=()=>{
  if(!writable())return
  mine().alphaLock=!mine().alphaLock
  if(mine().alphaLock&&erase)setTool(false)
  persist()
 }
 const presets={wash:[56,56,30],mix:[48,85,20],round:[8,100,35],pencil:[4,65,18],ink:[7,100,68],marker:[36,56,32],air:[84,25,25]}
 $('coBrush').onchange=()=>{
  if(!writable())return
  setTool(false)
  const values=presets[$('coBrush').value]
  ;['liveSize','penAlpha','lvSmooth'].forEach((id,i)=>{$(id).value=values[i];$(id).oninput()})
 }
 function textured(c,line,start,tileX,tileY){
  const {pts,brush,size,color,widths}=line
  c.save()
  if(line.clip){c.beginPath();c.rect(...line.clip);c.clip()}
  c.globalCompositeOperation='source-over'
  c.fillStyle=color
  for(let i=start;i<pts.length;i+=2){
   const x=pts[i],y=pts[i+1],u=i?pts[i-2]:x,v=i?pts[i-1]:y
   const r=(widths?.[i/2]??size)/2,prev=widths?.[i/2-1]/2||r
   if(tileX!==undefined){
    const margin=Math.max(prev,r)*1.25+2
    if(Math.max(x,u)+margin<tileX||Math.max(y,v)+margin<tileY||
       Math.min(x,u)-margin>tileX+tileSize||Math.min(y,v)-margin>tileY+tileSize)continue
   }
   const count=Math.max(1,Math.ceil(Math.hypot(x-u,y-v)/Math.max(.7,r*.22)))
   for(let j=1;j<=count;j++){
    const t=j/count,a=u+(x-u)*t,b=v+(y-v)*t,d=prev+(r-prev)*t
    if(brush==='air'){
     const grad=c.createRadialGradient(a,b,0,a,b,d);grad.addColorStop(0,color+'88');grad.addColorStop(1,color+'00')
     c.fillStyle=grad;c.fillRect(a-d,b-d,d*2,d*2)
    }else if(brush==='marker')c.fillRect(a-d,b-d*.55,d*2,d*1.1)
    else{
     let seed=(Math.round(a*67+b*463)^i^j)|0
     const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223)>>>0)/4294967296
     for(let k=0;k<Math.min(200,d*d*1.6+4);k++){
      const theta=rnd()*Math.PI*2,dist=d*Math.sqrt(rnd())
      c.fillRect(a+dist*Math.cos(theta),b+dist*Math.sin(theta),Math.max(.8,d*.12),Math.max(.8,d*.12))
     }
    }
   }
  }
  c.restore()
 }
 const settings=l=>({alphaLock:!!l.alphaLock,opacity:l.opacity??100,blend:l.blend??'source-over',clip:!!l.clip})
 function flood(c,line){
  const [x0,y0,w,h]=line.clip||[0,0,W,H]
  const x=Math.floor(line.pts[0])-x0,y=Math.floor(line.pts[1])-y0
  if(x<0||x>=w||y<0||y>=h)return
  const src=new Uint32Array(c.getImageData(x0,y0,w,h).data.buffer)
  const seen=new Uint8Array(w*h),queue=new Uint32Array(w*h),seed=x+y*w,target=src[seed]
  if(line.radius||line.tolerance){
   closeGaps(src,seen,queue,w,h,seed,line.tolerance||0,line.radius||0)
   if(!seen[seed])return false
  }
  else{
  let end=0
  function add(i){if(!seen[i]&&src[i]===target){seen[i]=1;queue[end++]=i}}
  add(seed)
  for(let j=0;j<end;j++){
   const i=queue[j]
   if(i%w)add(i-1)
   if(i%w<w-1)add(i+1)
   if(i>=w)add(i-w)
   if(i<w*(h-1))add(i+w)
  }
  }
  c.save();c.globalCompositeOperation=line.lock?'source-atop':'source-over';c.globalAlpha=line.alpha/100;c.fillStyle=line.color
  for(let i=0;i<seen.length;){
   if(!seen[i]){i++;continue}
   const left=i++
   while(i%w&&seen[i])i++
   c.fillRect(x0+left%w,y0+Math.floor(left/w),i-left,1)
  }
  c.restore()
 }
 // Apply opacity once to the entire stroke, including overlapping pressure samples.
 const wet=new WeakMap()

 // Keep the original alpha under a wet stroke only in tiles the pen touches.
 const tileSize=192
 function damage(line,start){
  const pts=line.pts,pad=Math.ceil(line.size*.7)+4
  let x=W,y=H,right=0,bottom=0
  for(let i=Math.max(0,start-2);i<pts.length;i+=2){
   x=Math.min(x,pts[i]);y=Math.min(y,pts[i+1])
   right=Math.max(right,pts[i]);bottom=Math.max(bottom,pts[i+1])
  }
  return [Math.max(0,Math.floor(x)-pad),Math.max(0,Math.floor(y)-pad),Math.min(W,Math.ceil(right)+pad),Math.min(H,Math.ceil(bottom)+pad)]
 }
 function damageForLayer(line,start){
  // Tonal dabs interpolate along each segment with the destination radius.
  if(lan?.e2&&line.pro&&line.tones&&!line.axis&&!line.geometry){
   const box=damage(line,0)
   if(!line.widths||line.widths.every(w=>w<=line.size))return box
  }
  if(line.pro||line.stamp||line.transform||line.raster||line.fill)return full
  const {pts,widths,brush,size}=line
  let x=W,y=H,u=0,v=0
  for(let k=Math.max(0,start-2);k<pts.length;k+=2){
   const r=(widths?.[k/2]??size)/2
   const a=(brush==='pencil'?1.2:1)*r+3,b=brush==='marker'?r*.55+3:a
   x=Math.min(x,pts[k]-a);y=Math.min(y,pts[k+1]-b)
   u=Math.max(u,pts[k]+a);v=Math.max(v,pts[k+1]+b)
  }
  return [Math.max(0,Math.floor(x)),Math.max(0,Math.floor(y)),Math.min(W,Math.ceil(u)),Math.min(H,Math.ceil(v))]
 }
 const tileCanvas=()=>Object.assign(document.createElement('canvas'),{width:tileSize,height:tileSize})
 function dabTiles(l,line,start,bounds){
  const c=g(l.bitmap),[x,y,u,v]=bounds
  let tiles=wet.get(l)
  if(!tiles||!start){tiles=new Map();wet.set(l,tiles)}
  c.save()
  for(let a=x-x%tileSize;a<u;a+=tileSize)for(let b=y-y%tileSize;b<v;b+=tileSize){
   const key=b*W+a
   let tile=tiles.get(key)
   if(!tile){
    tile={ink:tileCanvas(),base:tileCanvas()}
    g(tile.base).drawImage(l.bitmap,-a,-b)
    g(tile.ink).translate(-a,-b)
    tiles.set(key,tile)
   }
   strokePath(g(tile.ink),line,start,false)
   c.globalAlpha=1;c.globalCompositeOperation='source-over'
   c.clearRect(a,b,tileSize,tileSize);c.drawImage(tile.base,a,b)
   c.globalAlpha=line.alpha/100;c.globalCompositeOperation=line.lock?'source-atop':line.erase?'destination-out':'source-over'
   c.drawImage(tile.ink,a,b)
  }
  c.restore()
 }
 // Historical strokes already have all points. Reuse one tile and composite it once.
 const replayTile=tileCanvas()
 function replayInk(c,line){
  const ink=g(replayTile),[x,y,u,v]=damage(line,0)
  c.save();c.globalAlpha=line.alpha/100
  c.globalCompositeOperation=line.lock?'source-atop':line.erase?'destination-out':'source-over'
  for(let a=x-x%tileSize;a<u;a+=tileSize)for(let b=y-y%tileSize;b<v;b+=tileSize){
   ink.resetTransform();ink.clearRect(0,0,tileSize,tileSize)
   ink.translate(-a,-b);strokePath(ink,line,0,false,a,b)
   c.drawImage(replayTile,a,b)
  }
  c.restore()
 }
 function trace(l,line,start=0,preview=false){
  const c=g(l.bitmap)
  const bounds=damageForLayer(line,start)
  extend(l.bitmap,bounds)
  if(line.stamp||line.pro){applyPro(c,line,bounds);return bounds}
  if(line.transform)return transformPixels(c,line)
  if(line.raster)return decodeRuns(line.raster,c)
  if(line.fill)return flood(c,line)
  if(!line.lock&&(line.alpha??100)===100)strokePath(c,line,start,line.erase)
  else{
   // Replay on the same tile grid so gradients round identically at tile edges.
   if(preview)dabTiles(l,line,start,damage(line,start))
   else replayInk(c,line)
  }
  return bounds
 }
 const mapBox=el('div','mapBox','<canvas width="288" height="180" id="navMap" aria-label="画布导航，点击或拖动定位"></canvas>')
 const mini=mapBox.firstChild
 surface.append(mapBox)
 const mapBtn=el('button','soft','小地图')
 mapBtn.id='showMap';$('lvReset').after(mapBtn)
 mapBox.hidden=true
 mapBtn.onclick=()=>{mapBox.hidden=!mapBox.hidden;mapBtn.classList.toggle('selected',!mapBox.hidden);mapDraw()}
 function mapDraw(){
  if(mapBox.hidden||!state)return
  const c=g(mini),inverse=mat.inverse(),w=surface.clientWidth,h=surface.clientHeight
  c.drawImage(board,0,0,288,180)
  c.save();c.scale(.2,.2);c.lineWidth=6
  c.strokeStyle='#8972b6'
  for(const id of state.room.zones||[])if(id)c.strokeRect(...zone(id))
  c.beginPath()
  for(const [x,y] of [[0,0],[w,0],[w,h],[0,h]]){
   const pt=inverse.transformPoint({x,y});c.lineTo(pt.x,pt.y)
  }
  c.closePath();c.fillStyle='#0abda62b';c.fill();c.strokeStyle='#00786b';c.lineWidth=11;c.stroke();c.restore()
 }
 function locate(e){
  const r=mini.getBoundingClientRect()
  const x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height
  const pt=mat.transformPoint({x,y})
  ox+=surface.clientWidth/2-pt.x;oy+=surface.clientHeight/2-pt.y;adapt()
 }
 mini.onpointerdown=e=>{if(!state.stroke&&!drag){mini.setPointerCapture(e.pointerId);locate(e)}}
 mini.onpointermove=e=>{if(mini.hasPointerCapture(e.pointerId)&&!state.stroke)locate(e)}
 function fresh(name){
  const bitmap=make()
  coverage.set(bitmap,[W,H,0,0])
  return {name,alphaLock:false,bitmap,opacity:100,clip:false,blend:'source-over',visible:true,lines:[],redo:[],
   ...(lan?{layerId:newLayerKey(),permit:null}:{})}
 }
 const layer=p=>p.layers[p.index]
 const mine=()=>layer(member(me))
 const panel=el('dialog','roomPanel',`<div class="liveCount"><strong>房间管理</strong><button id="closeAdmin">关闭 ×</button></div>
 <div class="adminActions"><button id="lockRoom"></button><button id="saveTeam" class="primary">保存合绘工程</button></div>
 <p id="lockHint"></p><h3>绘画区域</h3>
 <select id="gridMode" aria-label="分区模式"><option value="0">自由合绘</option><option value="2">左右两区</option><option value="4">四格 · 2 × 2</option><option value="6">六格 · 3 × 2</option><option value="8">八格 · 4 × 2</option></select>
 <div id="zoneFields"></div><button class="primary" id="applyZones">应用分区</button>
 <p>按从左到右、从上到下排列。每人可分配一格，空格禁止落笔。旧笔迹保留，分区期间不能清空、隐藏、移动或删除图层。</p>
 <h3>成员管理</h3><div id="adminPeople"></div><p>移出后保留作品，解除限制后才能重新加入。转让后你将成为普通社员。</p>`)
 root.append(panel)
 const admin=el('button','soft','房间管理')
 admin.id='roomAdmin';$('livePause').after(admin)
 const grid=el('div','roomGrid','');paper.append(grid)
 const reconnect=el('button','soft','重新同步')
 reconnect.id='reconnect';$('liveSave').after(reconnect)
 const zoneToggle=el('button','soft','隐藏分区');reconnect.after(zoneToggle)
 zoneToggle.onclick=()=>{grid.hidden=!grid.hidden;zoneToggle.textContent=grid.hidden?'显示分区':'隐藏分区'}
 const zone=(id,r=state.room)=>{
  const z=r.zones,i=z?.indexOf(id)
  if(!z?.length||i<0)return null
  if(r.rects)return r.rects[i]
  const cols=z.length===2?2:z.length/2,w=W/cols,h=z.length===2?H:H/2
  return [i%cols*w,Math.floor(i/cols)*h,w,h]
 }
 const same=(a,b)=>String(a)===String(b)
 function displayGrid(){
  const r=state.room,z=r.zones||[]
  $('liveNumber').textContent=(r.locked?'已锁 · ':'')+'房号 '+r.id
  events.refresh()
  admin.hidden=r.owner!==me
  if(admin.hidden&&panel.open)panel.close()
  zoneToggle.hidden=!z.length
  grid.replaceChildren();grid.style.gridTemplateColumns='repeat('+(z.length===2?2:z.length/2||1)+',1fr)'
  z.forEach((id,i)=>{
   const cell=el('div',id===me?'mine':'','')
   const tag=el('span','','');tag.textContent=(i+1)+' 区 · '+(id?nick(id):'未分配')
   if(r.rects)events.position(cell,r.rects[i])
   cell.append(tag);grid.append(cell)
  })
 }
 function changeRoom(edit){
  const r=read(roomsKey+state.room.id)
  if(!r||r.live!==state.room.live||r.owner!==me)return
  edit(r)
  try{localStorage.setItem(roomsKey+r.id,JSON.stringify(r))}catch{return alert('未能保存房间设置')}
  applyPolicy(r);post('policy')
  if(panel.open)openAdmin()
 }
 const roster=()=>[...new Set([...ordered().map(p=>p.id),...(state.room.blocked||[]),...(state.room.zones||[]),...(state.room.admit||[])].filter(Boolean))]
 function zoneFields(){
  const box=$('zoneFields'),n=+$('gridMode').value
  box.replaceChildren();box.style.gridTemplateColumns='repeat('+(n===2?2:n/2||1)+',1fr)'
  for(let i=0;i<n;i++){
   const label=el('label','',(i+1)+' 区'),sel=document.createElement('select')
   sel.add(new Option('未分配',''))
   for(const id of roster())sel.add(new Option(nick(id),id))
   sel.value=state.room.zones?.[i]||'';label.append(sel);box.append(label)
  }
  events.zones(box,n)
 }
 $('gridMode').onchange=zoneFields
 $('applyZones').onclick=()=>{
  const z=[...$('zoneFields').querySelectorAll('select')].map(x=>x.value),ids=z.filter(Boolean)
  if(new Set(ids).size!==ids.length)return alert('每人只能分配一个区域')
  const rects=events.rectangles()
  if(rects&&!events.valid(rects,z.length))return alert('请填写整数坐标和正宽高，区域不能重叠或超出画布。')
  changeRoom(r=>{r.zones=z;r.rects=rects})
  panel.close()
 }
 $('lockRoom').onclick=()=>changeRoom(r=>{
  r.locked=!r.locked
  r.admit=r.locked?ordered().filter(p=>p.time).map(p=>p.id):[]
 })
 function openAdmin(){
  const r=state.room
  if(r.owner!==me)return
  $('lockRoom').textContent=r.locked?'解锁房间':'锁定房间'
  $('lockHint').textContent=r.locked?'已锁定，仅房主和锁定时在线的成员可以重连。':'当前允许新成员凭口令加入。保存工程前请大家先抬笔。'
  $('gridMode').value=r.zones?.length||0;zoneFields()
  const box=$('adminPeople');box.replaceChildren()
  for(const id of roster()){
   if(id===me)continue
   const row=el('div','personRow',''),online=state.people.get(id)?.time,blocked=r.blocked?.includes(id)
   row.append(document.createTextNode(nick(id)+(blocked?' · 已移出':online?' · 在线':' · 离线')))
   if(online&&!blocked){
    const give=el('button','soft','转让房主')
    give.onclick=()=>{if(!state.people.get(id)?.time)return alert('成员已离线，请重新选择');if(confirm('确认把房间转让给 '+nick(id)+'？'))changeRoom(d=>{
     d.owner=id;d.viewers=(d.viewers||[]).filter(x=>x!==id)
    })}
    if(!lan)row.append(give)
   }
   const kick=el('button','danger',blocked?'解除限制':'移出房间')
   kick.onclick=()=>{if(blocked||confirm('移出 '+nick(id)+' 并禁止重新加入？'))changeRoom(d=>{
    const ids=new Set(d.blocked)
    if(blocked)ids.delete(id);else ids.add(id)
    d.blocked=[...ids]
   })}
   row.append(kick);box.append(row)
  }
  if(!box.children.length)box.textContent='等待其他社员加入'
  if(!panel.open)panel.showModal()
 }
 admin.onclick=openAdmin;$('closeAdmin').onclick=()=>panel.close()
 function denied(r,id){
  if(r.blocked?.includes(id))return '已被房主移出，请联系房主解除限制'
  if(r.locked&&r.owner!==id&&!r.admit?.includes(id))return '房间已锁定，暂不接受新成员'
 }
 const resumeKey='hqw.live.resume'
 function remember(){
  try{sessionStorage.setItem(resumeKey,JSON.stringify({id:state.room.id,live:state.room.live,watch:member(me).watch}))}catch{}
 }
 async function recover(){
  const s=state
  if(!s||s.syncing)return
  if(lan?.e2){if(!s.stroke&&lan.ready())lan.sync();return}
  const r=read(roomsKey+s.room.id)
  if(r?.live!==s.room.live){cleanup();show('lobby');sync();return}
  applyPolicy(r)
  if(!state)return
  if(s.stroke){s.retry=true;return}
  s.syncing=true;s.retry=false
  try{
   if(lan){
    for(const p of ordered())if(p.temp)replay(p)
    sendState('hello');members();render();lan.sync();return
   }
   const channel=new BroadcastChannel('hqw-'+r.live)
   s.bc.close();s.bc=channel;channel.onmessage=receive;channel.onmessageerror=recover
   for(const p of ordered())if(p.temp)replay(p)
   sendState('hello')
   if(s.retry)throw Error('channel unavailable')
   const rows=await storeLayer(db=>db.index('byRoom').getAll(r.live))
   if(state!==s)return
   for(const row of rows)if(row.user!==me)restore(row)
   members();render();reconnect.textContent='已同步 ↻'
  }catch{if(state===s){s.retry=true;reconnect.textContent='同步失败 · 重试'}}
  finally{s.syncing=false}
 }
 reconnect.onclick=recover
 window.addEventListener('online',recover)
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&!lan?.e2)recover()})
 const importBtn=el('button','soft','恢复合绘工程'),picker=document.createElement('input')
 importBtn.id='teamImport';picker.type='file';picker.accept='.hqwroom';picker.hidden=true;picker.id='teamFile'
 $('join').before(importBtn,picker)
 importBtn.onclick=()=>{if(!me){pending=()=>{alert('已登录，请再次点击「恢复合绘工程」选择文件。')};auth();return}picker.click()}

 function validate(doc){
  function check(ok){if(!ok)throw '工程格式或数据超出限制，未导入。'}
  const uuid=id=>typeof id==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(id)
  check(doc?.format==='hqw-room-1'&&doc.width===W&&doc.height===H&&typeof doc.name==='string'&&doc.name.length<=18)
  check(Array.isArray(doc.people)&&doc.people.length>0&&doc.people.length<=32)
  const ids=new Set()
  let points=0,count=0
  for(const p of doc.people){
   check(uuid(p.user)&&!ids.has(p.user)&&typeof p.nick==='string'&&p.nick.length<=32)
   ids.add(p.user)
   check(Array.isArray(p.layers)&&p.layers.length&&p.layers.length<=6&&Number.isInteger(p.index)&&p.index>=0&&p.index<p.layers.length)
   count+=p.layers.length;check(count<=64)
   for(const l of p.layers){
    check(typeof l.name==='string'&&l.name.length<=32&&typeof l.visible==='boolean'&&Array.isArray(l.lines))
    check(l.opacity===undefined||(Number.isInteger(l.opacity)&&l.opacity>=0&&l.opacity<=100))
    check(l.blend===undefined||(typeof l.blend==='string'&&Object.hasOwn(paint.modes,l.blend)))
    check(l.clip===undefined||(typeof l.clip==='boolean'&&(!l.clip||p.layers[0]!==l)))
    check(l.alphaLock===undefined||typeof l.alphaLock==='boolean')
    for(const a of l.lines){
     if(a.stamp!==undefined){
      check(typeof a.remove==='boolean'&&a.pro===undefined&&a.raster===undefined&&a.transform===undefined)
      if(a.clip!=null){
       check(Array.isArray(a.clip)&&a.clip.length===4&&a.clip.every(Number.isInteger))
       const [x,y,w,h]=a.clip;check(x>=0&&y>=0&&w>0&&h>0&&x+w<=W&&y+h<=H)
      }
      decodeRuns(a.stamp);continue
     }
     check(a.radius===undefined||Number.isInteger(a.radius)&&a.radius>=0&&a.radius<=6)
     check(a.tolerance===undefined||Number.isInteger(a.tolerance)&&a.tolerance>=0&&a.tolerance<=255)
     if(a.pro!==undefined){
      check(a.pro===true&&!a.erase&&!a.fill&&a.raster===undefined&&a.transform===undefined)
      check(['','line','rect','oval'].includes(a.geometry)&&['','x','y','xy'].includes(a.axis))
      check(!a.geometry||a.pts.length===4)
      check(a.tones===undefined||Array.isArray(a.tones)&&a.tones.length===a.pts.length/2&&a.tones.every(v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)))
     }
     if(a.raster!==undefined||a.transform!==undefined){
      if(a.clip!=null){
       check(Array.isArray(a.clip)&&a.clip.length===4&&a.clip.every(Number.isInteger))
       const [x,y,w,h]=a.clip;check(x>=0&&y>=0&&w>0&&h>0&&x+w<=W&&y+h<=H)
      }
      if(a.raster!==undefined){
       check(a===l.lines[0]&&a.transform===undefined);decodeRuns(a.raster);continue
      }
      check(Array.isArray(a.pts)&&a.pts.length>=6&&a.pts.length<=20000&&a.pts.length%2===0&&a.pts.every(Number.isFinite))
      check(Array.isArray(a.transform)&&a.transform.length===5&&a.transform.every(Number.isFinite))
      check(a.transform.slice(2,4).every(x=>Math.abs(x)>=.05&&Math.abs(x)<=4)&&Math.abs(a.transform[4])<=180&&fits(a))
      points+=a.pts.length/2;check(points<=1500000);continue
     }
     check(a.lock===undefined||typeof a.lock==='boolean')
     check(a.brush===undefined||typeof a.brush==='string'&&Object.hasOwn(presets,a.brush))
     check(a.alpha===undefined||(Number.isInteger(a.alpha)&&a.alpha>=1&&a.alpha<=100))
     check(a.fill===undefined||(a.fill===true&&!a.erase&&a.pts.length===2&&a.alpha>0))
     check(typeof a.erase==='boolean'&&typeof a.color==='string'&&/^#[0-9a-f]{6}$/i.test(a.color)&&Number.isFinite(a.size)&&a.size>0&&a.size<=90)
     check(Array.isArray(a.pts)&&a.pts.length>=2&&a.pts.length%2===0&&a.pts.every((v,i)=>Number.isFinite(v)&&v>=0&&v<=(i%2?H:W)))
     points+=a.pts.length/2;check(points<=1500000)
     if(a.widths!==undefined)check(Array.isArray(a.widths)&&a.widths.length===a.pts.length/2&&a.widths.every(v=>Number.isFinite(v)&&v>0&&v<=90))
     if(a.clip!=null){
      check(Array.isArray(a.clip)&&a.clip.length===4&&a.clip.every(Number.isInteger))
      const [x,y,w,h]=a.clip;check(x>=0&&y>=0&&w>0&&h>0&&x+w<=W&&y+h<=H)
     }
    }
   }
  }
  for(const k of ['zones','blocked','viewers','admit']){
   const a=doc[k];check(Array.isArray(a)&&a.length<=32&&a.every(id=>ids.has(id)||(k==='zones'&&id==='')))
   check(new Set(a.filter(Boolean)).size===a.filter(Boolean).length)
  }
  if(doc.rects!==undefined)check(events.valid(doc.rects,doc.zones.length))
  check([0,2,4,6,8].includes(doc.zones.length)&&ids.has(doc.owner)&&typeof doc.locked==='boolean'&&typeof doc.paused==='boolean')
 }
 function teamDoc(){
  const r=state.room
  const users=new Set([...roster(),...(r.viewers||[])])
  return {format:'hqw-room-1',name:r.name,width:W,height:H,owner:me,rects:r.rects,zones:r.zones||[],blocked:r.blocked||[],viewers:r.viewers||[],admit:r.admit||[],locked:!!r.locked,paused:!!r.paused,
   people:[...users].map(user=>{
    const {layers,index}=record(member(user),false);return {user,nick:nick(user),index,layers}
   })}
 }
 async function forkRoom(d,uid){
   validate(d)
   const live=crypto.randomUUID()
   await storeLayer(db=>{for(const p of d.people)db.put({room:live,user:p.user,rev:1,layers:p.layers,index:p.index})},true)
   let id
   do{id=String(Math.floor(Math.random()*900000)+100000)}while(read(roomsKey+id))
   const room={id,live,name:d.name,owner:uid,labels:Object.fromEntries(d.people.map(p=>[p.user,p.nick])),zones:d.zones,rects:d.rects,paused:d.paused,locked:d.locked,admit:d.admit,blocked:d.blocked.filter(x=>x!==uid),viewers:d.viewers.filter(x=>x!==uid)}
   try{localStorage.setItem(roomsKey+id,JSON.stringify(room))}catch(e){await purge(room);throw e}
   return id
 }
 const versions=el('details','versions','<summary>历史版本 · 每 30 秒检查，保留 10 份</summary><button id="snapshotNow" class="soft">立即备份</button><small id="versionInfo"></small><div id="versionList"></div>')
 $('adminPeople').parentNode.querySelector('.adminActions').after(versions)
 let historyDB
 async function archive(action,write=false){
  if(!historyDB)historyDB=new Promise((resolve,reject)=>{
   const req=indexedDB.open('hqw-room-history',1)
   req.onupgradeneeded=()=>req.result.createObjectStore('versions',{keyPath:['room','time']})
   req.onerror=()=>reject(req.error);req.onsuccess=()=>resolve(req.result)
  })
  const db=await historyDB
  return new Promise((resolve,reject)=>{
   const tx=db.transaction('versions',write?'readwrite':'readonly')
   const req=action(tx.objectStore('versions'))
   tx.oncomplete=()=>resolve(req?.result);tx.onabort=()=>reject(tx.error)
  })
 }
 const range=id=>IDBKeyRange.bound([id,0],[id,Number.MAX_SAFE_INTEGER])
 function ownerHere(s){return s&&state===s&&s.room.owner===me&&read(roomsKey+s.room.id)?.owner===me&&read(roomsKey+s.room.id)?.live===s.room.live}
 async function listVersions(){
  const s=state
  if(!ownerHere(s))return
  const list=$('versionList')
  try{
   const keys=await archive(db=>db.getAllKeys(range(s.room.live)))
   if(!ownerHere(s))return
   list.replaceChildren()
   if(!keys.length)list.textContent='暂无版本，首次备份后会显示在这里。'
   for(const key of keys.reverse()){
    const row=el('div','personRow',''),btn=el('button','soft','恢复到新房')
    row.append(new Date(key[1]).toLocaleString('zh-CN',{hour12:false}),btn);list.append(row)
    btn.onclick=async()=>{
     if(!ownerHere(s)||!confirm('将此版本恢复到新房间？原房间和在线社员不受影响，当前窗口将进入新房间。'))return
     btn.disabled=true
     try{
      const entry=await archive(db=>db.get(key))
      if(!ownerHere(s)||!entry)throw Error()
      const id=await forkRoom(JSON.parse(entry.json),me)
      if(!ownerHere(s))return
      if(!mayLeave())return alert('副本已创建，房号 '+id)
      cleanup();show('lobby');sync();roomDialog('join',id)
     }catch{alert('版本已过期或存储空间不足，原房间未被覆盖。')}
     finally{btn.disabled=false}
    }
   }
  }catch{list.textContent='无法读取历史版本，请手动保存工程。'}
 }
 versions.ontoggle=()=>{if(versions.open)listVersions()}
 async function backup(manual=false){
  const s=state
  if(!ownerHere(s)||s.backing)return
  s.backing=true
  const info=$('versionInfo')
  try{
   await s.queue
   const rows=await storeLayer(db=>db.index('byRoom').getAll(s.room.live))
   if(!ownerHere(s))return
   for(const row of rows)if(row.user!==me&&row.rev>(s.people.get(row.user)?.rev??0)){
    restore(row);members();render()
   }
   const doc=teamDoc()
   validate(doc)
   const json=JSON.stringify(doc)
   if(!manual&&s.lastBackup===json)return
   if(new Blob([json]).size>32*1024*1024)throw Error()
   const room=s.room.live,time=Date.now()
   await archive(db=>{
    db.put({room,time,json})
    const all=db.getAllKeys(range(room))
    all.onsuccess=()=>{for(const k of all.result.slice(0,-10))db.delete(k)}
   },true)
   if(!ownerHere(s))return
   s.lastBackup=json
   info.textContent=(manual?'手动':'自动')+'备份于 '+new Date(time).toLocaleTimeString('zh-CN')
   if(versions.open)listVersions()
  }catch{
   if(state===s){
    info.textContent='备份失败，请检查空间并保存工程'
    $('liveSave').textContent=info.textContent
   }
  }finally{s.backing=false}
 }
 $('snapshotNow').onclick=()=>backup(true)
 $('saveTeam').onclick=async()=>{
  const s=state
  if(s.room.owner!==me)return
  await s.queue
  let saved
  try{saved=lan?.e2?[]:await storeLayer(db=>db.index('byRoom').getAll(s.room.live))}
  catch{return alert('无法读取完整画布，请先检查本机存储。')}
  if(state!==s||s.room.owner!==me||read(roomsKey+s.room.id)?.owner!==me)return
  for(const row of saved)if(row.user!==me)restore(row)
  members();render()
  if(s.stroke||sharing?.waiting()||ordered().some(p=>p.temp))return alert('请等大家抬笔并完成同步后再保存。')
  const r=s.room,doc=teamDoc()
  try{
   validate(doc)
   const blob=new Blob([JSON.stringify(doc)],{type:'application/json'})
   if(blob.size>32*1024*1024)throw '超过 32 MiB，请先导出 PNG。'
   const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=r.name+'.hqwroom';a.click()
   setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(e){alert('工程未保存，请先导出 PNG。'+e)}
 }
 picker.onchange=async()=>{
  const file=picker.files[0],uid=me;picker.value=''
  if(!file||!uid)return
  try{
   if(file.size>32*1024*1024)throw '文件超过 32 MiB'
   const d=JSON.parse(await file.text());validate(d)
   if(me!==uid||state||!confirm('恢复「'+d.name+'」的 '+d.people.length+' 名成员图层到新房间？当前账号将成为房主，原房间保持不变。'))return
   const id=await forkRoom(d,uid)
   sync();roomDialog('join',id)
  }catch(e){alert(typeof e==='string'?e:'文件无效或本机存储不足，无法恢复工程。')}
 }


 function allowed(id,room=state.room){
  return !!room&&!denied(room,id)&&(!room.zones?.length||!!zone(id,room))&&(room.owner===id||(!room.paused&&!room.viewers?.includes(id)&&!member(id).watch))
 }
 function writable(applying=false){
  if(events.following()||lan?.e2&&!lan.ready())return false
  if(!state||state.stroke||(sel&&!applying))return false
  const latest=read(roomsKey+state.room.id)
  return latest?.live===state.room.live&&same(zone(me),zone(me,latest))&&allowed(me,latest)
 }
 function policy(id){
  const r=read(roomsKey+state.room.id)
  if(!r||r.live!==state.room.live||me!==r.owner||id===me)return
  if(id){
   const v=new Set(r.viewers)
   if(v.has(id))v.delete(id);else v.add(id)
   r.viewers=[...v]
  }else r.paused=!r.paused
  try{localStorage.setItem(roomsKey+r.id,JSON.stringify(r))}catch{return alert('权限未能保存。')}
  applyPolicy(r);post('policy')
 }
 function cancel(p){
  if(p.id===me&&state.stroke){
   if(sharing?.cancelStroke())return
   if(state.stroke.line.pro)endPro()
   const id=state.stroke.id;state.stroke=null
   if(board.hasPointerCapture(id))board.releasePointerCapture(id)
   post('cancel')
  }
  replay(p);p.marker.hidden=true
 }
 function applyPolicy(r){
  if(!r||r.live!==state.room.live)return
  const before=allowed(me)
  if(denied(r,me)){cleanup();show('lobby');sync();alert(denied(r,me));return}
  if(state.room.owner!==r.owner){
   say(nick(r.owner)+' 成为房主')
   if(r.owner===me){member(me).watch=false;post('role')}
  }
  if(!same(state.room.zones,r.zones)||!same(state.room.rects,r.rects)){grid.hidden=false;say(r.zones?.length?'分区已更新，只有本人负责的格子可以落笔。':'已恢复自由合绘。');zoneToggle.textContent='隐藏分区'}
  state.room=r
  for(const id of r.blocked||[])if(state.people.has(id)){const p=member(id);p.time=0;p.marker.hidden=true}
  for(const p of ordered()){
   const line=p.id===me?state.stroke?.line:p.temp
   if(line&&(!allowed(p.id)||!same(line.clip,zone(p.id))))cancel(p)
  }
  if(before!==allowed(me))say(allowed(me)?'已恢复绘画权限。':'当前只读，仍可聊天和调整视角。')
  members();render()
 }
 $('livePause').onclick=()=>policy(null)
 $('lvWatch').onclick=()=>{
  if(sel||state.stroke||$('lvWatch').hidden)return
  const p=member(me);p.watch=!p.watch;post('role');members();render()
 }
 function members(){
  displayGrid();remember()
  const list=$('liveMembers');list.replaceChildren()
  const host=state.room.owner===me
  $('livePause').hidden=!host
  $('livePause').textContent=state.room.paused?'恢复社员绘画':'暂停社员绘画'
  $('lvWatch').hidden=host||!!state.room.paused||!!state.room.viewers?.includes(me)||!!(lan&&state.room.zones?.length&&!zone(me))
  $('lvWatch').textContent=member(me).watch?'退出旁观':'切换旁观'
  $('liveRole').textContent=state.room.zones?.length&&!zone(me)?(host?'房主 · 未分区':'旁观 · 未分区'):host?'房主':allowed(me)?'绘画社员':state.room.paused?'只读 · 全员暂停':'只读观众'
  root.classList.toggle('viewOnly',!allowed(me))
  artCursor.refresh()
  community?.role(member(me).watch,!$('lvWatch').hidden)
  let count=0
  for(const p of ordered().reverse()){
   const online=!!p.time||p.id===me
   if(online)count++
   const item=el('div','personRow','<i></i><b></b><span></span>')
   item.querySelector('i').style.background=tint(p.id)
   item.querySelector('b').textContent=nick(p.id)+(p.id===me?'（我）':'')
   item.lastChild.textContent=(!online?'离线':p.id===state.room.owner?'房主':allowed(p.id)?'绘画':'观众')+' · '+p.layers.length+' 层'
   if(host&&p.id!==me&&!state.room.blocked?.includes(p.id)){
    const b=el('button','soft',state.room.viewers?.includes(p.id)?'解除只读':'设为只读')
    b.dataset.user=p.id;b.onclick=()=>policy(p.id);item.append(b)
   }
   list.append(sharing?sharing.card(p,item):item)
  }
  $('online').textContent=count+' 人在线'
  sharing?.refresh()
  refreshLayers()
 }
 function refreshLayers(){
  const split=!!state.room.zones?.length
  const p=member(me),a=mine(),list=$('lvList')
  list.replaceChildren()
  for(let i=p.layers.length-1;i>=0;i--){
   const l=p.layers[i],entry=el('div',p.index===i?'lvRow selected':'lvRow','<button></button><button></button>')
   entry.firstChild.textContent=l.visible?'显示':'隐藏'
   entry.firstChild.disabled=split
   entry.firstChild.onclick=()=>{if(writable()&&!state.room.zones?.length){l.visible=!l.visible;persist()}}
   entry.lastChild.textContent=(l.clip?'↳ ':'')+l.name+' · '+l.opacity+'%'+(l.permit?' · 允许擦除':'')
   entry.lastChild.onclick=()=>{if(writable()){p.index=i;refreshLayers();updateHistory()}}
   list.append(entry)
  }
  $('lvAdd').disabled=p.layers.length>=6
  $('lvDelete').disabled=split||p.layers.length===1
  $('lvUp').disabled=split||p.index===p.layers.length-1
  $('lvDown').disabled=split||!p.index
  own.inert=!allowed(me);updateStyle();coUI()
  sharing?.access()
  $('lvRename').disabled=own.inert
  if(own.inert)for(const button of own.querySelectorAll('button'))button.disabled=true
  for(const b of root.querySelectorAll('.liveBrush button:not(.teaHome),.liveBrush input,.teaExtras button,.teaExtras input,#lvPressure,#lvSmooth'))b.disabled=!allowed(me)
 }
 $('lvAdd').onclick=()=>{
  if(!writable())return
  const p=member(me);if(p.layers.length>=6)return
  let n=1;while(p.layers.some(l=>l.name==='图层 '+n))n++
  if(state.room.zones?.length)p.index=p.layers.length-1
  p.layers.splice(++p.index,0,fresh('图层 '+n));persist()
 }
 $('lvRename').onclick=()=>{
  if(!writable())return
  const v=prompt('我的图层名称',mine().name)?.trim().slice(0,12)
  if(v&&writable()){mine().name=v;persist()}
 }
 $('lvDelete').onclick=()=>{
  if(!writable())return
  const p=member(me)
  if(!state.room.zones?.length&&p.layers.length>1&&confirm('删除当前个人图层？删除后无法撤销。')&&writable()){
   p.layers.splice(p.index,1);p.layers[0].clip=false;p.index=Math.min(p.index,p.layers.length-1);persist()
  }
 }
 function moveLayer(d){
  if(!writable())return
  const p=member(me),i=p.index
  if(state.room.zones?.length||!p.layers[i+d])return
  p.layers.splice(i+d,0,p.layers.splice(i,1)[0]);p.index+=d;p.layers[0].clip=false;persist()
 }
 $('lvUp').onclick=()=>moveLayer(1);$('lvDown').onclick=()=>moveLayer(-1)
 function displayLayers(){
  return ordered().flatMap(p=>sharing?sharing.view(p):p.layers)
 }
 function exportBoard(){
  if(!sharing)return board
  const image=make()
  compositeRoom(g(image),ordered().flatMap(p=>p.layers))
  return image
 }
 function render(bounds){
  const layers=displayLayers()
  if(bounds&&!sel&&!layers.some(l=>l.clip)){
   const [x,y,u,v]=bounds,w=u-x,h=v-y
   out.save();out.fillStyle='#fff';out.fillRect(x,y,w,h)
   for(const l of layers)if(l.visible&&l.opacity){
    out.globalCompositeOperation=l.blend;out.globalAlpha=l.opacity/100
    out.drawImage(l.bitmap,x,y,w,h,x,y,w,h)
   }
   out.restore()
  }else compositeRoom(out,sel?.preview?layers.map(l=>sel.layer===l?{...l,bitmap:sel.preview}:l):layers,sel?full:bounds)
  mapDraw();updateHistory()
 }
 function updateHistory(){
  const a=mine(),block=!allowed(me)||!!state.stroke||!!sel||!!sharing?.active()
  $('liveClear').disabled=a.alphaLock||!!state.room.zones?.length||!a.lines.length||block
  $('liveUndo').disabled=block||!editable(a.lines.at(-1))||!!a.lines.at(-1)?.raster&&!splitAllowed(member(me))
  $('liveRedo').disabled=block||!editable(a.redo.at(-1))&&!canRejoin(member(me))
 }
 function editable(line){return line&&(!state.room.zones?.length||same(line.clip,zone(me)))}
 function strokePath(c,line,start,remove,tileX,tileY){
  if(['marker','air','pencil'].includes(line.brush))return textured(c,line,start,tileX,tileY)
  const pts=line.pts
  if(line.clip){c.save();c.beginPath();c.rect(...line.clip);c.clip()}
  c.globalCompositeOperation=remove?'destination-out':'source-over'
  c.fillStyle=c.strokeStyle=line.color;c.lineWidth=line.size;c.lineCap='round'
  const radius=i=>(line.widths?.[i/2]??line.size)/2
  function dot(i){c.beginPath();c.arc(pts[i],pts[i+1],radius(i),0,Math.PI*2);c.fill()}
  if(!start)dot(0)
  for(let i=Math.max(2,start);i<pts.length;i+=2){
   const x=pts[i-2],y=pts[i-1],u=pts[i],v=pts[i+1]
   if(!line.widths){c.beginPath();c.moveTo(x,y);c.lineTo(u,v);c.stroke();continue}
   const a=Math.atan2(v-y,u-x),nx=-Math.sin(a),ny=Math.cos(a),r=radius(i-2),s=radius(i)
   c.beginPath();c.moveTo(x+nx*r,y+ny*r);c.lineTo(u+nx*s,v+ny*s)
   c.lineTo(u-nx*s,v-ny*s);c.lineTo(x-nx*r,y-ny*r);c.closePath();c.fill();dot(i)
  }
  if(line.clip)c.restore()
 }
 function redraw(l){
  checkpoint.delete(l)
  wet.delete(l)
  coverage.set(l.bitmap,[W,H,0,0])
  l.bitmap.getContext('2d').clearRect(0,0,W,H)
  for(const line of l.lines)trace(l,line)
 }
 function replay(p){for(const l of p.layers)redraw(l);p.temp=null}
 // An incoming snapshot can be ahead by just one pen stroke. Reuse an already
 // committed bitmap only when its entire history is an exact prefix. A revision
 // number or layer name alone cannot distinguish appends from undo/reorder.
 function canExtend(old,lines){
  if(!old||old.lines.length>lines.length)return false
  return old.lines.every((op,i)=>JSON.stringify(op)===JSON.stringify(lines[i]))
 }
 // Prepared canvases never enter a room record or an exported project.
 const prepared=new WeakMap(),checkpoint=new WeakMap()
 async function prepareLayers(rows,cache,progress,valid){
  const total=rows.reduce((s,r)=>s+r.layers.length,0)
  let done=0,at=performance.now()
  for(const row of rows)for(const [index,l] of row.layers.entries()){
   if(!valid())return
   const next=fresh(l.name),start=await cache.restore(row.user,index,l.lines,next.bitmap)
   if(start){
    // Pixels can include imported areas beyond the latest brush bounds.
    coverage.delete(next.bitmap)
    checkpoint.set(next,{index,count:start})
   }
   for(let j=start;j<l.lines.length;j++){
    trace(next,l.lines[j])
    if(performance.now()-at>60){
     progress(done,total)
     await new Promise(ok=>setTimeout(ok,0))
     if(!valid())return
     at=performance.now()
    }
   }
   cache.counters.replayed+=l.lines.length-start
   prepared.set(l,next);done++
  }
 }
 function scheduleSnapshots(s){
  const cache=s.bc.snapshots
  if(!cache?.enabled()||s.snapWork||s.snapTimer)return
  function schedule(){
   if(state===s&&cache.enabled())s.snapTimer=setTimeout(step,55)
  }
  async function step(){
   s.snapTimer=null
   if(state!==s||!cache.enabled())return
   if(!s.bc.ready()||s.bc.queue.size||s.stroke){schedule();return}
   for(const p of ordered()){
    if(p.temp)continue
    for(const [index,l] of p.layers.entries()){
     const prev=checkpoint.get(l),count=l.lines.length
     if(count<32||prev&&prev.index===index&&count>=prev.count&&count-prev.count<32)continue
     checkpoint.set(l,{index,count});s.snapWork=true
     try{await cache.save(p.id,index,l)}finally{s.snapWork=false;schedule()}
     return
    }
   }
  }
  schedule()
 }
 function unpack(p,data){
  const rows=data.layers||[{name:'图层 1',visible:true,lines:data.lines}]
  const previous=p.rev&&!p.temp&&p.id!==me?p.layers:[]
  p.layers=rows.map((l,i)=>{
   const old=previous[i],reuse=canExtend(old,l.lines)
   const ready=prepared.get(l)
   const next=ready|| (reuse?old:fresh(l.name))
   const start=ready?l.lines.length:reuse?old.lines.length:0
   Object.assign(next,settings(l),{name:l.name,visible:l.visible,lines:l.lines})
   if(lan){
    next.layerId=l.layerId||(i?newLayerKey():firstLanLayer)
    next.permit=l.permit??null
   }
   for(let j=start;j<l.lines.length;j++)trace(next,l.lines[j])
   return next
  })
  p.index=data.index||0;p.rev=data.rev;p.temp=null
 }
 function record(p,includeSharing=!!lan){
  return {room:state.room.live,user:p.id,rev:p.rev,index:p.index,
   layers:p.layers.map(l=>({name:l.name,...settings(l),visible:l.visible,lines:l.lines.slice(),
    ...(includeSharing?{layerId:l.layerId,permit:l.permit}:{})}))}
 }
 function restore(data){
  const p=member(data.user)
  if(data.rev>p.rev)unpack(p,data)
 }
 function post(kind,detail={}){
  try{state.bc.postMessage({kind,user:me,watch:member(me).watch,...detail})}catch{
   const s=state
   // First failure gets a prompt retry. The heartbeat handles subsequent failures.
   if(!s.retry&&!s.syncing)queueMicrotask(()=>{if(state===s&&s.retry&&!s.stroke)recover()})
   s.retry=true;reconnect.textContent='通信中断 · 重试'
  }
 }
 function persist(append=false,dirty,assisted){
  const s=state,p=member(me)
  p.rev++
  const data=lan?.e2&&append?null:record(p)
  if(append){
   const index=assisted?.index??p.index
   post('finish',{rev:p.rev,index,line:p.layers[index].lines.at(-1),
    ...(assisted?{eraseId:assisted.eraseId,activeIndex:p.index}:{})})
  }
  else{post('commit',{record:data});members()}
  if(lan?.e2){
   const op=mine().lines.at(-1)
   if(append&&!op?.fill&&!op?.transform&&!op?.pro&&!op?.stamp)updateHistory();else render(dirty)
   return
  }
  $('liveSave').textContent='保存中…'
  s.pending=true
  s.queue=s.queue.then(()=>storeLayer(db=>db.put(data),true)).then(()=>{
   if(state===s&&p.rev===data.rev){s.pending=false;$('liveSave').textContent='我的图层已保存到本机'}
  }).catch(()=>{if(state===s)$('liveSave').textContent='保存失败，请导出 PNG'})
  const op=mine().lines.at(-1)
  if(append&&!op?.fill&&!op?.transform&&!op?.pro&&!op?.stamp)updateHistory();else render()
 }
 function sendState(kind){
  if(lan?.e2){if(kind==='hello')post(kind);return}
  post(kind,{record:record(member(me)),live:state.stroke?.peer||state.stroke?.line.pro?undefined:state.stroke?.line})}
 function leavePeer(p){
  events.offline(p.id)
  p.time=0;p.marker.hidden=true;p.watch=false
  if(p.temp){replay(p);render()}
  members()
 }
 function receive({data:m}){
  if(!state)return
  if(sharing?.receive(m))return
  if(m.user===me||!read(profiles+m.user))return
  if(m.kind==='policy'){applyPolicy(read(roomsKey+state.room.id));return}
  if(denied(state.room,m.user))return
  const p=member(m.user)
  if(m.kind==='bye'){leavePeer(p);return}
  const arriving=!p.time;p.time=Date.now()
  const roleChanged=p.watch!==m.watch;p.watch=m.watch
  if(arriving||roleChanged)members()
  if(arriving)say(nick(m.user)+' 加入了合绘')
  events.receive(m)
  if(m.kind==='hello')sendState('sync')
  if(m.kind==='ping'&&(m.rev>p.rev||(p.temp&&!m.drawing)))post('ask',{target:p.id})
  if(m.kind==='ask'&&(!m.target||m.target===me))sendState('sync')
  if(m.kind==='cancel'){cancel(p);render();return}
  if(m.record&&m.record.user===p.id){
   // Most hello replies describe a revision already loaded from IndexedDB.
   if(m.record.rev<p.rev||m.record.rev===p.rev&&!p.temp&&!m.live)return
   restore(m.record)
   if(!m.live&&p.temp&&m.record.rev===p.rev)replay(p)
   if(m.live&&same(m.live.clip,zone(p.id))&&allowed(p.id)&&m.record.rev===p.rev){if(p.temp)replay(p);p.index=m.record.index;p.temp=m.live;trace(layer(p),m.live,0,true)}
   members();render()
  }
  if(m.kind==='finish'&&m.rev>p.rev){
   if(m.rev!==p.rev+1||!p.layers[m.index]){post('ask',{target:p.id});return}
   const l=p.layers[m.index]
   p.rev=m.rev;p.index=m.eraseId&&p.layers[m.activeIndex]?m.activeIndex:m.index;l.lines.push(m.line)
   if(!p.temp&&(m.eraseId||m.line.pro||m.line.stamp)){render(trace(l,m.line))}
   else if(!p.temp||p.temp.pts.length!==m.line.pts?.length){redraw(l);render()}
   wet.delete(l);p.temp=null
   sharing?.committed(m)
  }
  if(m.kind==='chat')say(m.text,m.user)
  if(m.kind==='hide')p.marker.hidden=true
  if(!allowed(p.id))return
  if(m.pos){p.marker.hidden=false;place(p,m.pos);p.lastMove=Date.now()}
  if(m.kind==='begin'&&same(m.line.clip,zone(p.id))&&p.layers[m.index]){
   if(p.temp)replay(p)
   p.index=m.index;p.temp=m.line;render(trace(layer(p),m.line,0,true))
  }
  if(m.kind==='part'&&p.temp){
   const start=p.temp.pts.length
   p.temp.pts.push(...m.pts)
   if(m.widths)p.temp.widths.push(...m.widths)
   render(trace(layer(p),p.temp,start,true))
  }
 }
 function xy(e){
  const r=surface.getBoundingClientRect(),v=mat.inverse().transformPoint({x:e.clientX-r.left,y:e.clientY-r.top})
  return [Math.max(0,Math.min(W,v.x)),Math.max(0,Math.min(H,v.y))]
 }
 function pressure(e,size){
  const f=Math.min(1,Math.max(0,e.pressure))
  $('lvForce').value=Math.round(f*100)+'%';return size*(.12+.88*f**Number($('teaCurve').value))
 }
 board.onpointerdown=e=>{
  if(events.following())return
  const tail=e.pointerType==='pen'&&(e.button===5||!!(e.buttons&32))
  if(!writable()||e.button!==0&&!tail)return
  if(!tail&&special==='pick'){
   const [x,y]=xy(e),rgb=out.getImageData(Math.min(W-1,x|0),Math.min(H-1,y|0),1,1).data
   ink('#'+[...rgb.slice(0,3)].map(v=>v.toString(16).padStart(2,'0')).join(''));return
  }
  const peer=!!sharing?.active()
  if(peer&&!sharing.ready()){setTool(false);tip('对方的图层已不可擦除');return}
  if(!peer&&!mine().visible){$('liveSave').textContent='请先显示自己的当前层';return}
  const clip=zone(me),[x,y]=xy(e)
  if(clip&&(x<clip[0]||x>=clip[0]+clip[2]||y<clip[1]||y>=clip[1]+clip[3])){$('liveSave').textContent='请在分配给自己的区域内落笔';return}
  if(!peer&&mine().alphaLock&&(tail||erase&&special!=='fill'))return hint('请先解锁透明像素再擦除')
  const pos=xy(e),line={clip,lock:!peer&&mine().alphaLock,brush:tail||erase?'round':$('coBrush').value,alpha:+$('penAlpha').value,pts:pos.slice(),size:+$('liveSize').value,color:$('liveColor').value,erase:tail||erase}
  if(!tail&&special==='fill'){
   line.fill=true;line.erase=false;line.tolerance=+$('proTolerance').value;line.radius=+$('proGap').value
   if(trace(mine(),line)===false)return tip('填充区域太窄，请调小闭合半径')
   mine().lines.push(line);mine().redo=[];persist(true);return
  }
  board.setPointerCapture(e.pointerId)
  if(e.pointerType==='pen'&&$('lvPressure').checked)line.widths=[pressure(e,line.size)]
  else $('lvForce').value='固定'
  state.stroke={id:e.pointerId,line,lag:+$('lvSmooth').value/100,peer}
  if(peer){sharing.draw(line,0);return}
  const geometry=$('proShape').value,axis=$('proAxis').value
  const wetBrush=['wash','mix'].includes(line.brush)
  if(!line.erase&&(geometry||axis||wetBrush)){
   Object.assign(line,{pro:true,geometry,axis})
   if(geometry){line.pts.push(...pos);delete line.widths}
   else if(wetBrush)line.tones=[]
   previewPro(line,0);return
  }
  const bounds=trace(mine(),line,0,true);post('begin',{line,pos,index:member(me).index});render(bounds)
 }
 board.onpointermove=e=>{
  if(!state)return
  const pos=xy(e),st=state.stroke
  if(!st){
   if(allowed(me)&&performance.now()-state.move>22){post('cursor',{pos});state.move=performance.now()}
   return
  }
  if(st.id!==e.pointerId)return
  const {pts,widths,size}=st.line,start=pts.length,end=e.type==='pointerup'
  if(st.line.pro){
   if(st.line.geometry)pts.splice(2,2,...pos)
   else{
    const x=pts.at(-2),y=pts.at(-1),k=end?1:1-st.lag*.92/(1+Math.hypot(pos[0]-x,pos[1]-y)/85)
    pts.push(x+(pos[0]-x)*k,y+(pos[1]-y)*k)
    if(widths)widths.push(end?widths.at(-1):pressure(e,size))
   }
   previewPro(st.line,start);return
  }
  const samples=end?null:e.getCoalescedEvents?.()
  for(const item of samples?.length?samples:[e]){
   const [x,y]=xy(item),a=pts.at(-2),b=pts.at(-1)
   const k=end?1:1-st.lag*.92/(1+Math.hypot(x-a,y-b)/85)
   pts.push(a+(x-a)*k,b+(y-b)*k)
   if(widths)widths.push(end?widths.at(-1):pressure(item,size))
  }
  if(st.peer){sharing.draw(st.line,start);return}
  const bounds=trace(mine(),st.line,start,true);post('part',{pts:pts.slice(start),widths:widths?.slice(start/2),pos});render(bounds)
 }
 function finish(e){
  const st=state?.stroke
  if(!st||st.id!==e.pointerId)return
  const latest=read(roomsKey+state.room.id)
  if(e.type!=='pointerup'||latest?.live!==state.room.live||!same(st.line.clip,zone(me,latest))||!allowed(me,latest)){
   cancel(member(me));render();return
  }
  board.onpointermove(e)
  if(st.peer){state.stroke=null;sharing.finish(st.line);return}
  if(st.line.pro){state.stroke=null;endPro();commitArt(st.line);return}
  wet.delete(mine());mine().lines.push(st.line);state.stroke=null;mine().redo=[];persist(true)
 }
 board.onpointerup=board.onpointercancel=board.onlostpointercapture=finish
 board.onpointerleave=()=>{if(state&&!state.stroke)post('hide')}
 function canRejoin(p){
  const last=p.rejoin
  return last&&last.rev===p.rev&&last.a===layer(p)&&canMerge(p)
 }
 function historyMove(undo){
  if(!writable()||sharing?.active())return
  const p=mine(),from=undo?p.lines:p.redo,to=undo?p.redo:p.lines
  const user=member(me)
  if(!undo&&canRejoin(user)){user.rejoin=null;$('coMerge').click();return}
  if(undo&&from.at(-1)?.raster){
   if(!splitAllowed(user))return
   const {b,a}=p.splitBack
   user.layers.splice(user.index,1,b,a);user.index++
   user.rejoin={rev:user.rev+1,a};persist();return
  }
  if(!editable(from.at(-1)))return
  to.push(from.pop());redraw(p);persist()
 }
 $('liveUndo').onclick=()=>historyMove(true);$('liveRedo').onclick=()=>historyMove(false)
 $('liveClear').onclick=()=>{
  if(writable()&&!mine().alphaLock&&!state.room.zones?.length&&confirm('清空自己的当前层？其他图层不受影响。')&&writable()){
   const p=mine();p.redo=p.lines.slice().reverse();p.lines=[];redraw(p);persist()
  }
 }
 let composing=false
 $('chatBox').oncompositionstart=()=>composing=true
 $('chatBox').oncompositionend=()=>composing=false
 $('chatBox').onkeydown=e=>{if(e.key==='Enter'&&(e.isComposing||composing||e.keyCode===229)){e.stopPropagation()}}
 $('chatForm').onsubmit=e=>{
  e.preventDefault()
  const input=$('chatBox'),text=input.value.trim()
  if(!state||composing||!text)return
  post('chat',{text});say(text,me);input.value='';input.focus()
 }
 window.addEventListener('keydown',e=>{
  if(!state||events.following()||document.querySelector('dialog[open]')||panel.open||pro.open||e.isComposing||e.target===$('chatBox'))return
  if((e.ctrlKey||e.metaKey)&&!e.target.matches('input,textarea,select')){
   const k=e.key.toLowerCase()
   if(sel&&['c','x'].includes(k)){e.preventDefault();copyArea(k==='x');return}
   if(!sel&&k==='v'&&copied){e.preventDefault();pasteArea();return}
  }
  if(sel){
   if(e.key==='Escape'){e.preventDefault();stopSel()}
   if(e.key==='Enter'){e.preventDefault();$('coOK').click()}
   return
  }
  if(e.target.matches('input,textarea,select'))return
  if((e.ctrlKey||e.metaKey)&&['z','y'].includes(e.key.toLowerCase())){
   e.preventDefault();historyMove(e.key.toLowerCase()==='z'&&!e.shiftKey)
  }else if(!e.metaKey&&!e.ctrlKey&&!e.altKey){
   if(['l','m'].includes(e.key.toLowerCase()))beginSel(e.key.toLowerCase()==='l')
   if(allowed(me)&&e.key.toLowerCase()==='g')selectExtra('fill')
   if(allowed(me)&&e.key.toLowerCase()==='i')selectExtra('pick')
   if(e.key==='0')$('lvReset').click()
   if(['[',']'].includes(e.key)&&allowed(me)){
    const size=$('liveSize')
    size.value=+size.value+(e.key==='['?-1:1);size.oninput()
   }
   if(e.key.toLowerCase()==='h')switchPan(!pan)
   if(e.key.toLowerCase()==='b')$('livePen').click()
   if(e.key.toLowerCase()==='e')setTool(true)
  }
 })
 $('livePNG').onclick=()=>{
  if(sharing?.waiting())return tip('请等协作擦除同步后再导出')
  const a=document.createElement('a');a.href=exportBoard().toDataURL();a.download=state.room.name+'.png';a.click()
 }
 $('secondTab').onclick=()=>{
  const url=new URL(location.href);url.hash='room-'+state.room.id
  window.open(url.href,'_blank','noopener,width=1180,height=840')
 }
 function cleanup(keep=false){
  if(!state)return
  resetNavigation();layout();events.leave();community?.leave();sharing?.reset()
  stopSel();endPro();pro.close();copied=null;$('proPaste').disabled=true;$('refClose').click()
  $('proAxis').value=$('proShape').value=$('proName').value=''
  for(const input of pro.querySelectorAll('[type=range]')){input.value=0;input.oninput()}
  panel.close();if(!keep)try{sessionStorage.removeItem(resumeKey)}catch{}
  const s=state;post('bye');clearInterval(s.backupTimer);clearInterval(s.timer);clearTimeout(s.snapTimer);s.bc.close(keep)
  state=null;s.queue.finally(s.release)
  root.hidden=true;document.body.classList.remove('inLive')
  $('messages').replaceChildren();$('chatBox').value='';composing=false
  $('pointers').replaceChildren();$('liveMembers').replaceChildren()
  out.clearRect(0,0,W,H)
 }
 function mayLeave(){if((lan?.waiting()||sharing?.waiting())&&!confirm("仍有笔迹未确认同步，是否离开？"))return false;return !sel&&!state.stroke&&(!state.pending||confirm('图层还未确认保存，请先导出 PNG。仍要离开吗？'))}
 $('exitLive').onclick=()=>{if(mayLeave()){cleanup();show('lobby');sync()}}
 $('liveCopy').onclick=()=>{
  if(!mayLeave())return
  const rows=ordered().flatMap(p=>p.layers.map(l=>({l,p})))
  if(rows.length>12)return alert('图层超过 12 层，请导出 PNG。')
  const doc=paint.blankDoc(W,H),name=state.room.name
  doc.layers=rows.map(({l,p})=>({...doc.layers[0],...settings(l),bitmap:l.bitmap,visible:l.visible,name:(nick(p.id)+' · '+l.name).slice(0,20)}))
  doc.index=rows.findIndex(({l})=>l===mine())
  cleanup();openStudio(name+' · 副本',null,doc);paint.change()
 }
 window.addEventListener('beforeunload',e=>{
  if(state&&(state.pending||state.stroke||sel||sharing?.waiting())){e.preventDefault();e.returnValue=true}
 })
 window.addEventListener('pagehide',()=>cleanup(true))
 window.addEventListener('storage',e=>{
  if(lan||!e.key?.startsWith(roomsKey))return
  if(state&&read(roomsKey+state.room.id)?.live!==state.room.live){
   cleanup();show('lobby');alert('房间已解散。')
  }
  if(!state)sync()
  else if(e.key===roomsKey+state.room.id)applyPolicy(read(e.key))
 })
 async function enter(room,watch=false){
  if(!lan&&(!window.BroadcastChannel||!navigator.locks))throw '此浏览器缺少窗口通信或锁支持，请使用新版 Edge 或 Chrome。'
  const uid=me,form=modal.querySelector('form')
  let release
  if(lan)release=()=>{}
  const acquired=lan||await new Promise((ok,fail)=>{
   navigator.locks.request('hqw-'+room.live+'-'+uid,{ifAvailable:true},lock=>{
    if(!lock){ok(false);return}
    return new Promise(resolve=>{release=resolve;ok(true)})
   }).catch(fail)
  })
  if(!acquired)throw '该账号已在合绘中，请使用另一个测试账号。'
  try{
   const saved=lan?lan.rows():await storeLayer(db=>db.index('byRoom').getAll(room.live))
   if(!lan&&(!modal.open||!form.isConnected||uid!==me)){release();return}
   const latest=read(roomsKey+room.id)
   if(latest?.live!==room.live)throw '房间已解散'
   if(denied(latest,uid))throw denied(latest,uid)
   room=latest
   const bc=lan?lan.channelFor():new BroadcastChannel('hqw-'+room.live)
   state={room,bc,release,people:new Map(),redo:[],move:-100,queue:Promise.resolve()}
   modal.close();show('lobby');document.body.classList.add('inLive');root.hidden=false
   $('liveName').textContent=room.name;$('liveNumber').textContent='房号 '+room.id
   $('liveSave').textContent=lan?.e2?'每笔抬笔后提交至服务端':lan?'临时画室 · 结束前请保存作品':'每笔结束后自动保存到本机'
   for(const data of saved)restore(data)
   $('lvForce').value='等待用笔';member(me).time=Date.now();member(me).watch=watch&&room.owner!==me;members();render();setTool(false);$('lvReset').click()
   say(lan?.e2&&location.protocol==='https:'?'云端合绘 · 请定期导出整房工程。':lan?.e2?'本地联机测试 · 已确认的笔迹保存到本机服务端。请定期导出整房工程。':lan?'本次为临时局域网合绘，结束前请导出 PNG 或请房主保存工程。':'点击「另开窗口」，用不同账号登录，输入口令 2468。若弹窗被拦截，可再次打开本页后手动加入。')
   grid.hidden=false;zoneToggle.textContent='隐藏分区';reconnect.textContent='重新同步'
   bc.onmessage=receive;bc.onmessageerror=recover;sendState('hello');state.tick=Date.now()
   versions.open=false;$('versionList').replaceChildren();$('versionInfo').textContent='仅房主在线时备份，保留最近 10 份已落笔内容'
   if(!lan)state.backupTimer=setInterval(()=>backup(),30000)
   if(lan?.e2)scheduleSnapshots(state)
   state.timer=setInterval(()=>{
    if(lan?.e2)scheduleSnapshots(state)
    const gap=Date.now()-state.tick;state.tick=Date.now()
    if(state.retry||gap>10000){recover();return}
    post('ping',{rev:member(me).rev,drawing:!!state.stroke})
    for(const p of state.people.values())if(p.id!==me){
     if(Date.now()-p.lastMove>4800)p.marker.hidden=true
     if(p.time&&Date.now()-p.time>18000)leavePeer(p)
    }
   },2500)
  }catch(e){if(state)cleanup();else release();throw e}
 }
 // Professional tools share the existing layer history, permissions and room storage.
 const pro=el('dialog','proPanel',`
 <div class="liveCount"><strong>专业工具</strong><button id="proDone">完成</button></div>
 <h3>油漆桶 · 当前图层</h3>
 <label>颜色容差 <input type="range" id="proTolerance" min="0" max="255" value="0"><output>0</output></label>
 <label>闭合半径 <input type="range" id="proGap" min="0" max="6" value="0"><output>0</output> px</label>
 <button id="proFill">使用油漆桶</button>
 <small>容差按每个颜色和透明度通道计算。闭合可跨过细小断口，也可能略过狭窄区域。</small>
 <h3>画笔预设 · 本机账号</h3>
 <div><input maxlength="18" id="proName" placeholder="预设名称"><button id="proSave">保存当前画笔</button></div>
 <div><select id="proList" aria-label="已保存画笔"></select><button id="proLoad">使用</button><button id="proDelete">删除</button></div>
 <small>保存笔型、颜色、粗细、不透明度、防抖、压感和对称设置。</small>
 <h3>图片</h3>
 <button id="proImport">导入新图层</button><button id="proReference">悬浮参考图</button>
 <small>PNG、JPEG、WebP，最多 16 MiB。导入后全房可见，参考图仅自己可见。</small>`)
 root.append(pro)
 const quick=el('span','proQuick',`<select id="proShape" aria-label="绘制方式"><option value="">自由绘画</option><option value="line">直线</option><option value="rect">矩形</option><option value="oval">椭圆</option></select>
 <select id="proAxis" aria-label="对称绘画"><option value="">关闭对称</option><option value="x">左右对称</option><option value="y">上下对称</option><option value="xy">四向对称</option></select>
 <button id="proPaste" disabled>粘贴</button><button id="proOpen">专业工具</button>`)
 actions.insertBefore(quick,$('coTip'))
 const cutBar=el('span','proQuick','<button id="proCopy">复制</button><button id="proCut">剪切</button>')
 adjust.insertBefore(cutBar,$('coAgain'))
 for(const [k,v] of [['wash','水彩笔'],['mix','混色笔']])$('coBrush').add(new Option(v,k))
 for(const input of pro.querySelectorAll('[type=range]'))input.oninput=()=>input.nextElementSibling.value=input.value
 const tip=t=>$('liveSave').textContent=t
 const presetKey=()=> 'hqw.brushes.'+me
 const brushFields=['coBrush','liveColor','liveSize','penAlpha','lvSmooth','proAxis']
 function listBrushes(){
  const list=$('proList');list.replaceChildren()
  for(const item of read(presetKey())||[])list.add(new Option(item.name,item.name))
  $('proLoad').disabled=!list.length||!writable();$('proDelete').disabled=!list.length
 }
 $('proOpen').onclick=()=>{
  if(!state||state.stroke||sel)return
  listBrushes()
  $('proFill').disabled=$('proImport').disabled=!writable()
  pro.showModal()
 }
 $('proDone').onclick=()=>pro.close()
 $('proFill').onclick=()=>{pro.close();$('teamFill').click()}
 function changeBrush(remove){
  const name=remove?$('proList').value:$('proName').value.trim()
  if(!name)return alert('请填写预设名称')
  const all=read(presetKey())||[],rest=all.filter(p=>p.name!==name)
  if((remove||rest.length!==all.length)&&!confirm((remove?'删除':'覆盖')+'「'+name+'」？'))return
  if(!remove)rest.push({name,values:brushFields.map(id=>$(id).value),pressure:$('lvPressure').checked})
  try{localStorage.setItem(presetKey(),JSON.stringify(rest))}catch{return alert('本机空间不足，预设未保存')}
  listBrushes();if(!remove)$('proList').value=name
 }
 $('proSave').onclick=()=>changeBrush(false)
 $('proDelete').onclick=()=>changeBrush(true)
 $('proLoad').onclick=()=>{
  if(!writable())return
  const item=(read(presetKey())||[]).find(p=>p.name===$('proList').value)
  if(!item)return listBrushes()
  brushFields.forEach((id,i)=>{$(id).value=item.values[i];$(id).oninput?.()})
  $('lvPressure').checked=item.pressure;$('proShape').value='';setTool(false);pro.close()
 }
 $('proShape').onchange=$('proAxis').onchange=()=>{setTool(false);tip('对称中心为画布或分区中心 · 抬笔后同步')}
 let copied=null
 function commitArt(op){
  trace(mine(),op);mine().lines.push(op);mine().redo=[];persist(true)
 }
 function stamp(bitmap,remove=false){
  const data=runs(bitmap)
  if(data.length>14000000)return alert('图片细节过多，请缩小图片再试')
  const op={stamp:data,remove,clip:zone(me)}
  if(new Blob([JSON.stringify(teamDoc()),data]).size>32*1024*1024-4096)return alert('将超过整房工程容量，请先保存工程')
  commitArt(op)
 }
 function copyArea(cut){
  if(!sel?.ready||sel.drag||!writable(true)||!same(sel.clip,zone(me)))return hint('请先完成选区')
  const bitmap=make(),c=g(bitmap),path=shape(sel.op.pts)
  c.save();c.clip(path);c.drawImage(mine().bitmap,0,0);c.restore()
  copied=bitmap;stopSel();$('proPaste').disabled=false
  if(cut){const mask=make();g(mask).fill(path);stamp(mask,true)}
  else tip('已复制原选区，可切换图层后粘贴')
 }
 $('proCopy').onclick=()=>copyArea(false);$('proCut').onclick=()=>copyArea(true)
 function pasteArea(){
  if(!writable()||!copied)return
  if(!mine().visible||mine().alphaLock)return tip('请先显示图层并解锁透明像素')
  stamp(copied)
 }
 $('proPaste').onclick=pasteArea
 const ref=el('div','proRef','<div>参考图 · 拖动移动 <button id="refClose">关闭</button></div><canvas></canvas><input type="range" aria-label="参考图宽度" min="130" max="600" value="240">')
 root.append(ref);ref.hidden=true
 const refPic=ref.querySelector('canvas'),refSize=ref.lastChild
 $('refClose').onclick=()=>{ref.hidden=true;refPic.width=1}
 function pinRef(x,y){
  ref.style.left=Math.max(0,Math.min(innerWidth-ref.offsetWidth,x))+'px'
  ref.style.top=Math.max(0,Math.min(innerHeight-ref.offsetHeight,y))+'px'
 }
 refSize.oninput=()=>{ref.style.width=refSize.value+'px';pinRef(ref.offsetLeft,ref.offsetTop)}
 ref.firstChild.onpointerdown=e=>{
  if(e.target!==ref.firstChild)return
  const h=e.target,x=e.clientX-ref.offsetLeft,y=e.clientY-ref.offsetTop
  h.setPointerCapture(e.pointerId);h.onpointermove=v=>{if(h.hasPointerCapture(v.pointerId))pinRef(v.clientX-x,v.clientY-y)}
 }
 window.addEventListener('resize',()=>{if(!ref.hidden)pinRef(ref.offsetLeft,ref.offsetTop)})
 function imageFile(reference){
  const s=state,input=document.createElement('input')
  input.type='file';input.accept='image/png,image/jpeg,image/webp'
  input.onchange=async()=>{
   const file=input.files[0]
   if(!file)return
   if(!input.accept.split(',').includes(file.type)||file.size>16777216)return alert('请选择 16 MiB 以内的 PNG、JPEG 或 WebP')
   let img
   try{
    img=await createImageBitmap(file)
    if(state!==s||!pro.open||(!reference&&!writable()))return
    pro.close()
    const [x,y,w,h]=reference?[0,0,1200,1200]:zone(me)||full
    const k=Math.min(1,w/img.width,h/img.height),a=Math.max(1,Math.round(img.width*k)),b=Math.max(1,Math.round(img.height*k))
    if(reference){
     refPic.width=a;refPic.height=b;g(refPic).drawImage(img,0,0,a,b)
     ref.hidden=false;refSize.oninput();pinRef(innerWidth-580,120)
    }else{
     if(member(me).layers.length>=6)return alert('已达 6 层，请先合并或删除图层')
     const bitmap=make();g(bitmap).drawImage(img,x+Math.floor((w-a)/2),y+Math.floor((h-b)/2),a,b)
     const data=runs(bitmap)
     if(new Blob([JSON.stringify(teamDoc()),data]).size>32*1024*1024-4096)return alert('将超过整房工程容量，请缩小图片')
     const p=member(me),l=fresh(file.name.slice(0,12))
     l.lines=[{stamp:data,remove:false,clip:zone(me)}];redraw(l)
     p.index=p.layers.length;p.layers.push(l);persist()
    }
   }catch{alert('无法读取图片，请检查格式或缩小图片')}
   finally{img?.close()}
  }
  input.click()
 }
 $('proImport').onclick=()=>imageFile(false);$('proReference').onclick=()=>imageFile(true)
 const paintPad=make()
 function drawPro(c,op,start=0){
  const {pts,size,color,axis,geometry,brush,tones}=op
  const [x,y,w,h]=op.clip||full
  const flips=axis==='xy'?[[1,1],[-1,1],[1,-1],[-1,-1]]:axis==='x'?[[1,1],[-1,1]]:axis==='y'?[[1,1],[1,-1]]:[[1,1]]
  for(const [sx,sy] of flips){
   c.save()
   c.beginPath();c.rect(x,y,w,h);c.clip()
   c.translate(sx<0?2*x+w:0,sy<0?2*y+h:0);c.scale(sx,sy)
   if(geometry){
    const [a,b,u,v]=pts
    c.strokeStyle=color;c.lineWidth=size;c.lineCap='round';c.lineJoin='round';c.beginPath()
    if(geometry==='line'){c.moveTo(a,b);c.lineTo(u,v)}
    if(geometry==='rect')c.rect(a,b,u-a,v-b)
    if(geometry==='oval')c.ellipse((a+u)/2,(b+v)/2,Math.abs(u-a)/2,Math.abs(v-b)/2,0,0,Math.PI*2)
    c.stroke()
   }else if(tones){
    for(let i=start;i<pts.length;i+=2){
     const j=i/2,r=(op.widths?.[j]??size)/2
     const a=pts[i],b=pts[i+1],u=i?pts[i-2]:a,v=i?pts[i-1]:b
     const count=Math.max(1,Math.ceil(Math.hypot(a-u,b-v)/Math.max(1,r*.25)))
     for(let t=1;t<=count;t++){
      const px=u+(a-u)*t/count,py=v+(b-v)*t/count
      const grad=c.createRadialGradient(px,py,0,px,py,r)
      grad.addColorStop(0,tones[j]+(brush==='wash'?'38':'a8'))
      grad.addColorStop(.78,tones[j]+(brush==='wash'?'24':'42'))
      grad.addColorStop(1,tones[j]+'00');c.fillStyle=grad;c.fillRect(px-r,py-r,r*2,r*2)
     }
    }
   }else strokePath(c,op,start,false)
   c.restore()
  }
 }
 function applyPro(c,op,bounds=full){
  const pad=g(paintPad),[x,y,u,v]=bounds,w=u-x,h=v-y
  pad.clearRect(x,y,w,h)
  if(op.stamp)decodeRuns(op.stamp,pad)
  else drawPro(pad,op)
  c.save()
  if(op.clip){c.beginPath();c.rect(...op.clip);c.clip()}
  c.globalAlpha=(op.alpha??100)/100
  c.globalCompositeOperation=op.remove?'destination-out':op.lock?'source-atop':'source-over'
  // Preserve the full-source alpha rounding of saved drawings. Restrict the destination only.
  if(bounds!==full){c.beginPath();c.rect(x,y,w,h);c.clip()}
  c.drawImage(paintPad,0,0);c.restore()
 }
 function addTone(line,pos){
  const [x,y]=pos
  const sample=g(mine().bitmap).getImageData(Math.min(W-1,x|0),Math.min(H-1,y|0),1,1).data
  const old=line.tones.at(-1)||line.color,water=line.brush==='wash'
  const f=sample[3]/255*(water ? .12 : line.tones.length ? .24 : .9)
  const channel=(s,i)=>parseInt(s.slice(i*2+1,i*2+3),16)
  line.tones.push('#'+[0,1,2].map(i=>{
   const carried=channel(old,i)*(water ? .92 : .99)+channel(line.color,i)*(water ? .08 : .01)
   return Math.round(carried*(1-f)+sample[i]*f).toString(16).padStart(2,'0')
  }).join(''))
 }
 function endPro(){
  outline.hidden=true;outline.style.opacity='';g(outline).clearRect(0,0,W,H)
 }
 function previewPro(line,start){
  const c=g(outline)
  if(!start||line.geometry)c.clearRect(0,0,W,H)
  outline.hidden=false;outline.style.opacity=line.alpha/100
  if(line.tones)addTone(line,line.pts.slice(-2))
  drawPro(c,line,start)
 }
 function closeGaps(src,seen,queue,w,h,seed,tolerance,radius){
  const bytes=new Uint8Array(src.buffer),pass=new Uint8Array(src.length)
  for(let i=0;i<src.length;i++){
   let ok=true
   for(let k=0;k<4;k++)if(Math.abs(bytes[4*i+k]-bytes[4*seed+k])>tolerance){ok=false;break}
   pass[i]=ok?1:0
  }
  // Erode the traversable area, then grow only the chosen component back.
  function spread(a,mode){
   const b=a.slice()
   for(let i=0;i<a.length;i++){
    if(a[i]===mode)continue
    if(i%w&&a[i-1]===mode||i%w<w-1&&a[i+1]===mode||i>=w&&a[i-w]===mode||i<a.length-w&&a[i+w]===mode)b[i]=mode
   }
   return b
  }
  let safe=pass
  for(let i=0;i<radius;i++)safe=spread(safe,0)
  let n=0
  function add(i){if(!seen[i]&&safe[i]){seen[i]=1;queue[n++]=i}}
  add(seed)
  for(let d=1;!n&&d<=radius;d++)for(const j of [seed-d,seed+d,seed-d*w,seed+d*w]){
   if(!n&&j>=0&&j<pass.length&&Math.abs(j%w-seed%w)<=d)add(j)
  }
  for(let j=0;j<n;j++){
   const i=queue[j]
   if(i%w)add(i-1)
   if(i%w<w-1)add(i+1)
   if(i>=w)add(i-w)
   if(i<pass.length-w)add(i+w)
  }
  for(let j=0;j<radius;j++){
   seen.set(spread(seen,1))
   for(let i=0;i<seen.length;i++)seen[i]&=pass[i]
  }
 }
 const events=clubEvents({root,exportBoard,paper,surface,ordered,nick,say,post,changeRoom,
  room:()=>state?.room,busy:()=>!!(sel||state?.stroke||drag),
  setView:v=>{zoom=v.zoom;angle=v.angle;adapt()},
  snapshot:()=>{
   if(sel||state.stroke||sharing?.waiting()||ordered().some(p=>p.temp))throw Error('请等大家抬笔、完成同步并结束选区后再生成作品')
   const artists=ordered().filter(p=>p.layers.some(l=>l.visible&&l.opacity&&l.lines.length))
   if(!artists.length)throw Error('先在可见图层画几笔吧')
   return artists.map(p=>nick(p.id))
  }})
 // Keep room actions and drawing preferences separate from the paper.
 const head=root.querySelector('.liveHead'),brush=root.querySelector('.liveBrush')
 const menu=el('div','teaMenu','')
 menu.id='teaMenu'
 for(const child of [...head.children])if(!['liveName','stopFollow'].includes(child.id))menu.append(child)
 const nav=el('div','teaNav','<button id="teaRoom" aria-controls="teaMenu">画室</button><button id="teaTools" aria-controls="teaSettings">工具</button><button id="teaSide" aria-controls="teaPeople">图层与聊天</button>')
 head.prepend(nav);head.append(menu)
 head.insertBefore($('liveName'),nav)
 root.querySelector('.liveSide').id='teaPeople'
 bar.id='teaSettings'
 const prefs=el('div','teaPrefs',`<label>压感 <select id="teaCurve" aria-label="压感曲线"><option value="1">标准</option><option value="0.65">轻压</option><option value="1.6">重压</option></select></label>
 <button id="teaTouch" aria-pressed="false" title="仅用笔时，手指不能落墨，双指仍可调整视图">手指绘画</button>`)
 bar.querySelector('.lvView').before(prefs)
 const teaHelp=el('small','teaHelp','双指旋转、缩放、平移 · 按住 R 左右移动鼠标旋转 · B 画笔 / E 橡皮 / 0 复位')
 bar.append(teaHelp)
 const sizeRow=$('liveSize').parentElement
 const extras=el('div','teaExtras','')
 extras.append(tools,$('liveSwatches'),$('liveClear'))
 bar.prepend(extras)
 brush.append(sizeRow)
 const home=el('button','teaHome','复位')
 home.onclick=()=>{if(!events.following())$('lvReset').click()}
 sizeRow.after(home)
 const compact=matchMedia('(max-width: 1100px), (max-height: 600px)')
 const toggle=(id,name,on)=>{
  root.classList.toggle(name,on)
  $(id).setAttribute('aria-expanded',String(on))
 }
 function closeMenu(){toggle('teaRoom','menuOpen',false)}
 function side(on,chat=false){
  toggle('teaSide','sideOpen',on)
  community?.panel(on,chat)
 }
 community=lan?.createUI?.({root,nav,capture:events.capture,side,compact})
 const sharing=lan?lanLayerControls({root,board,compact,side,state:()=>state,nick,allowed,writable,mine,make,render,trace,persist,post,setTool,members,tip}):null
 function layout(){
  closeMenu()
  side(!compact.matches)
  toggle('teaTools','toolsOpen',!compact.matches)
 }
 compact.addEventListener('change',layout);layout()
 $('teaRoom').onclick=()=>toggle('teaRoom','menuOpen',!root.classList.contains('menuOpen'))
 $('teaTools').onclick=()=>{
  if(compact.matches)side(false)
  toggle('teaTools','toolsOpen',!root.classList.contains('toolsOpen'))
 }
 $('teaSide').onclick=()=>side(!root.classList.contains('sideOpen')||root.classList.contains('chatOpen'))
 menu.addEventListener('click',e=>{if(e.target.closest('button'))closeMenu()})
 root.addEventListener('pointerdown',e=>{
  if(!surface.contains(e.target)&&!menu.contains(e.target)&&e.target!==$('teaRoom'))closeMenu()
 },true)
 root.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||root.querySelector('dialog[open]')||sel)return
  if(root.classList.contains('menuOpen')){closeMenu();$('teaRoom').focus()}
  else if(compact.matches||root.classList.contains('chatOpen'))side(false)
 })
 for(const [id,key] of Object.entries({livePen:'B',liveErase:'E',liveUndo:'Ctrl+Z',liveRedo:'Ctrl+Y',lvMove:'H',lvReset:'0'}))$(id).title=$(id).textContent+' · '+key
 const mode=el('span','teaMode','')
 sizeRow.prepend(mode)
 let penOnly=false
 function showMode(){
  const tool=pan?'拖动':special==='fill'?'填充':special==='pick'?'取色':erase?'橡皮':$('proShape').value?$('proShape').selectedOptions[0].text:$('coBrush').selectedOptions[0].text
  const label=(penOnly?'仅笔 · ':'')+tool+' '+Math.round(zoom*100)+'%'+(angle?' · '+Math.round(angle)+'°':'')
  if(mode.textContent!==label)mode.textContent=label
 }

 function touchMode(on){
  penOnly=on;showMode()
  $('teaTouch').textContent=on?'仅用笔':'手指绘画'
  $('teaTouch').setAttribute('aria-pressed',String(on))
 }
 $('teaTouch').onclick=()=>touchMode(!penOnly)
 const artCursor=makeArtCursor(surface,board,()=>{
  if(!state||pan||drag||sel||events.following()||!allowed(me))return null
  const line=state.stroke?.line
  if(!line&&special==='pick')return null
  if(!line&&special==='fill')return {kind:'fill',color:$('liveColor').value}
  // Use the recorded tip after smoothing and pressure, including the stylus eraser.
  return {kind:(line?.erase??erase)?'erase':'pen',matrix:mat,
   size:line?.widths?.at(-1)??line?.size??+$('liveSize').value,
   tip:line&&{x:line.pts.at(-2),y:line.pts.at(-1)}}
 })
 $('liveSize').addEventListener('input',artCursor.refresh)
 const bucketIcon=$('bucket').querySelector('svg').cloneNode(true)
 bucketIcon.setAttribute('aria-hidden','true')
 $('teamFill').prepend(bucketIcon)
 const resetNavigation=canvasNavigation({
  root,area:surface,board,cursor:artCursor,
  ready:()=>!!state&&!sel&&!drag&&!events.following(),
  ignore:e=>{
   if(e.type==='pointerdown'&&(root.classList.contains('menuOpen')||compact.matches&&root.classList.contains('sideOpen'))){
    closeMenu();if(compact.matches)side(false);e.stopImmediatePropagation();return true
   }
   if(sel&&penOnly&&e.pointerType==='touch')e.stopImmediatePropagation()
   return e.target===mini
  },
  pan:()=>pan,penOnly:()=>penOnly,strokeId:()=>state?.stroke?.id,tapOnly:()=>!!special,
  cancelStroke:()=>{cancel(member(me));render()},
  read:viewNow,apply:applyView
 })

 if(lan){
  lan.setup({prepareLayers,known(){
   if(!state||!lan.e2)return
   return {live:state.room.live,seen:Object.fromEntries(ordered().filter(p=>!p.temp).map(p=>[p.id,p.rev]))}
  },reconcile(r,rows){
   if(!state||r.live!==state.room.live)return
   if(state.stroke)cancel(member(me))
   for(const p of ordered())if(p.id!==me){
    if(p.temp)replay(p)
    p.time=0;p.marker.hidden=true
   }
   for(const row of rows)if(row.user!==me)restore(row)
   applyPolicy(r)
  }})
  if(lan.e2)$('liveSave').before($('serverStatus'))
  return {enter,purge}
 }
 const match=location.hash.match(/^#room-(\d{6})$/)
 if(match){
  location.hash=''
  roomDialog('join',match[1])
 }else try{
  const last=JSON.parse(sessionStorage.getItem(resumeKey))
  if(last&&read(roomsKey+last.id)?.live===last.live){
   roomDialog('join',last.id,last.watch)
  }
 }catch{}
 return {enter,purge}
})()

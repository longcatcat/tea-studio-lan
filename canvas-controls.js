// Screen-space positions are relative to the centre of the viewport.
function fingerPair(points,area){
 const [a,b]=points.values(),r=area.getBoundingClientRect()
 const dx=b.clientX-a.clientX,dy=b.clientY-a.clientY
 return {x:(a.clientX+b.clientX)/2-r.left-r.width/2,y:(a.clientY+b.clientY)/2-r.top-r.height/2,
  distance:Math.hypot(dx,dy),degrees:Math.atan2(dy,dx)*180/Math.PI}
}
function wrapAngle(a){return ((a+180)%360+360)%360-180}
function movePaper(view,from,to){
 // Keep the same paper point under the midpoint. Ignore unstable angles when fingers meet.
 const rotate=Math.min(from.distance,to.distance)>=8
 const delta=rotate?wrapAngle(to.degrees-from.degrees):0
 return transformPaper(view,from,to,delta,rotate?to.distance/from.distance:1)
}
function transformPaper(view,from,to,delta,ratio){
 const zoom=Math.max(.25,Math.min(10,view.zoom*ratio))
 const a=delta*Math.PI/180,c=Math.cos(a)*zoom/view.zoom,s=Math.sin(a)*zoom/view.zoom
 const x=view.x-from.x,y=view.y-from.y
 return {zoom,angle:wrapAngle(view.angle+(view.mirror||1)*delta),
  x:to.x+c*x-s*y,y:to.y+s*x+c*y}
}
function turnPaper(view,degrees){
 const origin={x:0,y:0}
 return transformPaper(view,origin,origin,degrees,1)
}
function canvasNavigation({root,area,board,cursor,ready,ignore,pan,penOnly,strokeId,cancelStroke,tapOnly,read,apply}){
 let turning=false,last=null,pending=null,pair=null,navigating=false
 const fingers=new Map()
 function clearTouch(){fingers.clear();pair=pending=null;navigating=false}
 function release(){
  if(!turning)return
  turning=false;area.classList.remove('turning')
  if(last&&document.elementFromPoint(last.clientX,last.clientY)===board)cursor.point(last)
 }
 function reset(){
  if(fingers.has(strokeId()))cancelStroke()
  last=null;release();clearTouch();cursor.clear()
 }
 window.addEventListener('blur',reset)
 window.addEventListener('keydown',e=>{
  if(e.key.toLowerCase()!=='r'||e.repeat||e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
  if(e.target.closest?.('input:not([type=range]):not([type=color]),textarea,select,[contenteditable]')||
     document.querySelector('dialog[open]')||!ready()||strokeId()!=null||fingers.size)return
  e.preventDefault();turning=true;area.classList.add('turning');cursor.clear()
 })
 window.addEventListener('keyup',e=>{if(e.key.toLowerCase()==='r'||e.code==='KeyR')release()})
 area.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')last=null})
 function mouse(e){
  const prev=last
  last={clientX:e.clientX,clientY:e.clientY,pointerType:'mouse'}
  if(!turning)return
  if(!ready()||document.querySelector('dialog[open]')){release();return}
  e.preventDefault();e.stopImmediatePropagation()
  if(e.type==='pointerdown')area.setPointerCapture(e.pointerId)
  if(e.type==='pointermove'&&prev){
   const dx=e.clientX-prev.clientX
   if(dx)apply(turnPaper(read(),dx*.5))
  }
 }
 function touch(e){
  const id=e.pointerId
  e.stopImmediatePropagation()
  if(e.type==='pointerdown'){
   if(strokeId()!=null&&!fingers.has(strokeId()))return
   const onPaper=e.target===board
   ;(onPaper?board:area).setPointerCapture(id)
   fingers.set(id,e)
   if(fingers.size===1){
    navigating=pan()||!onPaper
    if(!navigating&&!penOnly())pending=e
   }else{
    pending=null;navigating=true
    const first=strokeId()
    if(first!=null){cancelStroke();board.setPointerCapture(first)}
    pair=fingerPair(fingers,area)
   }
   return
  }
  if(!fingers.has(id))return
  const prev=fingers.get(id)
  if(e.type==='pointermove'){
   fingers.set(id,e)
   if(fingers.size>=2){
    const next=fingerPair(fingers,area)
    apply(movePaper(read(),pair,next));pair=next
   }else if(navigating){
    if(!penOnly()||pan()){
     const v=read()
     apply({...v,x:v.x+e.clientX-prev.clientX,y:v.y+e.clientY-prev.clientY})
    }
   }else{
    if(pending&&!tapOnly()&&Math.hypot(e.clientX-pending.clientX,e.clientY-pending.clientY)>3){
     board.onpointerdown(pending);pending=null
    }
    if(strokeId()===id)board.onpointermove(e)
   }
   return
  }
  if(e.type==='pointerup'&&pending&&!navigating&&!penOnly())board.onpointerdown(pending)
  if(strokeId()===id){
   if(e.type==='pointerup')board.onpointerup(e)
   else cancelStroke()
  }
  fingers.delete(id);pending=null
  pair=fingers.size>=2?fingerPair(fingers,area):null
  if(!fingers.size)clearTouch()
 }
 function handle(e){
  if(!area.contains(e.target)||ignore(e))return
  if(e.pointerType==='mouse'){mouse(e);return}
  if(!ready()){if(fingers.has(e.pointerId))reset();return}
  if(e.pointerType==='pen'&&e.type==='pointerdown'){reset();return}
  if(e.pointerType!=='touch')return
  release();touch(e)
  if(!navigating&&!penOnly()&&(pending||strokeId()===e.pointerId))cursor.point(e)
  else cursor.clear()
 }
 for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])root.addEventListener(type,handle,true)
 return reset
}

function rgbHex(values){
 if(values.length!==3||!values.every(v=>/^\d{1,3}$/.test(v)&&+v<=255))return null
 return '#'+values.map(v=>(+v).toString(16).padStart(2,'0')).join('')
}
function hexRGB(value){
 const code=value.trim().replace(/^#/,'')
 if(!/^[a-f\d]{6}$/i.test(code))return null
 return code.match(/../g).map(s=>parseInt(s,16))
}
function preciseColor(input){
 input.title='调色 · RGB / HEX'
 input.setAttribute('aria-label','调色，RGB 或 HEX')
 input.setAttribute('aria-haspopup','dialog')
 input.addEventListener('click',e=>{
  // Desktop keeps the native chooser. Phones and tablets use the same exact-value panel.
  if(!matchMedia('(pointer:coarse), (any-pointer:coarse), (max-width:900px)').matches)return
  e.preventDefault()
  if(!input.disabled)openColorEditor(input)
 })
}
function openColorEditor(input){
 const dlg=el('dialog','colorEditor',`
 <form novalidate>
  <div class="colorTitle"><strong>精确调色</strong><button type="button" class="colorCancel" autofocus>取消</button></div>
  <div class="colorCompare">
   <div><span></span>原色</div><div><span></span>新色</div>
  </div>
  <div class="colorMode">RGB <small>每项可滑动或填写 0–255</small></div>
  ${['红 R','绿 G','蓝 B'].map(name=>`<div class="rgbLine">
   <b>${name}</b><input type="range" aria-label="${name} 滑动" min="0" max="255" step="1">
   <input type="text" inputmode="numeric" aria-label="${name} 数值" autocomplete="off" spellcheck="false">
  </div>`).join('')}
  <label class="colorHex">HEX 色号<input type="text" aria-label="HEX 色号" placeholder="#314457" autocomplete="off" autocapitalize="characters" spellcheck="false"></label>
  <div class="colorWarning" role="status"></div>
  <div class="colorActions"><label>系统选色<input type="color" aria-label="系统选色"></label><button class="primary" type="submit">使用新色</button></div>
 </form>`)
 dlg.setAttribute('aria-label','精确调色')
 const form=dlg.querySelector('form'),hex=dlg.querySelector('.colorHex input'),picker=dlg.querySelector('input[type=color]')
 const nums=[...dlg.querySelectorAll('.rgbLine input[type=text]')],ranges=[...dlg.querySelectorAll('input[type=range]')]
 const [before,after]=dlg.querySelectorAll('.colorCompare span'),warn=dlg.querySelector('.colorWarning'),ok=dlg.querySelector('[type=submit]')
 let color
 function render(value,source){
  ok.disabled=!value
  warn.textContent=value?'':source===hex?'请输入 6 位十六进制色号，例如 #3A8FCE。':'红、绿、蓝都需要填写 0 到 255 的整数。'
  if(!value)return
  color=value
  const rgb=hexRGB(color)
  after.style.backgroundColor=picker.value=color
  dlg.style.setProperty('--chosen',color)
  if(source!==hex)hex.value=color.toUpperCase()
  ranges.forEach((range,i)=>{
   range.value=rgb[i]
   if(source!==nums[i])nums[i].value=rgb[i]
   const endpoint=n=>rgbHex(rgb.map((v,j)=>i===j?n:v))
   range.style.setProperty('--start',endpoint(0))
   range.style.setProperty('--end',endpoint(255))
  })
 }
 const readNumbers=source=>render(rgbHex(nums.map(n=>n.value)),source)
 nums.forEach((num,i)=>{
  num.oninput=()=>readNumbers(num)
  ranges[i].oninput=()=>{num.value=ranges[i].value;readNumbers(ranges[i])}
 })
 hex.oninput=()=>{const rgb=hexRGB(hex.value);render(rgb&&rgbHex(rgb),hex)}
 picker.oninput=()=>render(picker.value,picker)
 dlg.querySelector('.colorCancel').onclick=()=>dlg.close()
 dlg.onclose=()=>dlg.remove()
 form.onsubmit=e=>{
  e.preventDefault()
  if(ok.disabled)return
  if(!input.disabled&&input.isConnected){
   input.value=color
   input.dispatchEvent(new Event('input',{bubbles:true}))
   input.dispatchEvent(new Event('change',{bubbles:true}))
  }
  dlg.close()
 }
 before.style.backgroundColor=input.value
 render(input.value)
 document.body.append(dlg);dlg.showModal()
}

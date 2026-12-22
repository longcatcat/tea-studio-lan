// One affine transform drives both the CSS preview and all pointer coordinates.
let zoom=1,picking=false,moving=false,drag=null,bucketMode=false
const viewport=$('viewport')
let angle=0,mirror=1,offsetX=0,offsetY=0,matrix=new DOMMatrix()
function center(){
 const r=viewport.getBoundingClientRect()
 return [r.x+r.width/2,r.y+r.height/2]
}
function resizeCanvas(){
 if($('studio').hidden)return
 const w=canvas.width,h=canvas.height
 const scale=zoom*Math.max(.01,Math.min((viewport.clientWidth-26)/w,(viewport.clientHeight-26)/h))
 // Keep the centre of the view over the paper even at extreme pan offsets.
 const basis=new DOMMatrix().scale(mirror*scale,scale).rotate(angle)
 const local=basis.inverse().transformPoint({x:offsetX,y:offsetY})
 const bound=(n,m)=>Math.max(-m/2,Math.min(m/2,n))
 const pos=basis.transformPoint({x:bound(local.x,w),y:bound(local.y,h)})
 offsetX=pos.x;offsetY=pos.y
 matrix=new DOMMatrix().translate(offsetX,offsetY).multiply(basis).translate(-w/2,-h/2)
 canvas.style.transform=matrix.toString()
 $('scale').textContent=Math.round(zoom*100)+'%'
 $('angle').textContent=Math.round(angle)+'°'
 $('mirror').setAttribute('aria-pressed',mirror<0)
}
function point(e){
 const [x,y]=center()
 const p=matrix.inverse().transformPoint({x:e.clientX-x,y:e.clientY-y})
 return [p.x,p.y]
}
function changeZoom(factor,e){
 if(pointer!==null||drag)return
 const next=Math.min(10,Math.max(.25,zoom*factor)),ratio=next/zoom
 const [x,y]=center()
 offsetX=offsetX*ratio+(e?e.clientX-x:0)*(1-ratio)
 offsetY=offsetY*ratio+(e?e.clientY-y:0)*(1-ratio)
 zoom=next;resizeCanvas()
}
function resetView(){
 if(pointer!==null)return
 zoom=mirror=1;offsetX=offsetY=angle=0;resizeCanvas()
}
function resetDesk(){
 currentRoom='';$('roomTag').textContent='单机 · 1440 × 900';$('roomSave').hidden=true
 resetView()
}
function deskView(){return {angle,zoom,mirror,x:offsetX,y:offsetY}}
function applyDeskView(v){
 angle=v.angle;zoom=v.zoom;offsetX=v.x;offsetY=v.y;resizeCanvas()
}
function rotateView(delta){
 if(pointer!==null||drag)return
 applyDeskView(turnPaper(deskView(),delta))
}
$('angle').title='双指旋转，或按住 R 左右移动鼠标'
$('leftTurn').onclick=()=>rotateView(-15)
$('rightTurn').onclick=()=>rotateView(15)
$('mirror').onclick=()=>{
 if(pointer!==null)return
 mirror*=-1;offsetX*=-1;resizeCanvas()
}
$('plus').onclick=()=>changeZoom(1.25)
$('minus').onclick=()=>changeZoom(.8)
$('fit').onclick=resetView
viewport.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||!e.deltaY)return
 e.preventDefault()
 const delta=e.deltaY*(e.deltaMode===1?18:e.deltaMode===2?300:1)
 changeZoom(Math.exp(-Math.max(-200,Math.min(200,delta))*.002),e)
},{passive:false})
new ResizeObserver(resizeCanvas).observe(viewport)
function stopPan(){
 moving=false;drag=null;$('pan').classList.remove('selected')
 canvas.style.cursor=''
}
function stopPicker(){
 stopPan();picking=bucketMode=false
 $('picker').classList.remove('selected');$('bucket').classList.remove('selected')
 $('fillOptions').hidden=true
}
$('picker').onclick=()=>{
 if(picking)return stopPicker()
 stopPicker();picking=true;$('picker').classList.add('selected');canvas.style.cursor='copy'
}
$('bucket').onclick=()=>{
 if(bucketMode)return stopPicker()
 stopPicker();bucketMode=true;$('bucket').classList.add('selected');$('fillOptions').hidden=false
}
function sample(e){
 const pixel=ctx.getImageData(...point(e),1,1).data
 $('color').value='#'+Array.from(pixel.slice(0,3),n=>n.toString(16).padStart(2,'0')).join('')
 tool(false)
}
$('title').oninput=changed
$('myArt').onclick=()=>$('gallery').click()
$('back').onclick=()=>originPage==='album'?$('gallery').click():show('lobby')
window.addEventListener('keydown',e=>{
 if(e.isComposing||$('studio').hidden||document.querySelector('dialog[open]')||e.target===$('title')||!(e.ctrlKey||e.metaKey))return
 const id={s:'save',z:e.shiftKey?'redo':'undo',y:'redo'}[e.key.toLowerCase()]
 if(id){e.preventDefault();$(id).click()}
})
$('pan').onclick=()=>{
 if(moving)return stopPan()
 stopPicker();moving=true;$('pan').classList.add('selected');canvas.style.cursor='grab'
}
for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture']){
 canvas.addEventListener(type,e=>{
  if(!moving||pointer!==null)return
  e.stopImmediatePropagation()
  if(type==='pointerdown'&&!drag){
   canvas.setPointerCapture(e.pointerId)
   drag={id:e.pointerId,x:e.clientX-offsetX,y:e.clientY-offsetY}
   canvas.style.cursor='grabbing'
  }else if(drag?.id===e.pointerId){
   if(type==='pointermove'){
    offsetX=e.clientX-drag.x;offsetY=e.clientY-drag.y;resizeCanvas()
   }else{drag=null;canvas.style.cursor='grab'}
  }
 },true)
}


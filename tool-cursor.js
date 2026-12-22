// Keep previews outside the bitmap so strokes, undo, snapshots and exports stay clean.
function makeArtCursor(area,board,tool){
 const mark=el('div','artCursor',`
  <svg viewBox="0 0 34 37" width="34" height="37" fill="none" stroke="#203447" stroke-width="1.7" stroke-linejoin="round" stroke-linecap="round">
   <path d="M5 16 17 4l13 13-12 12Z" fill="#fff"/>
   <path d="M5 16h24L18 28Z" fill="currentColor"/>
   <path d="M19 13 11 5Q6 1 6 9v5"/>
   <path d="M5 25C4 27 1.7 29.5 1.7 32a3.3 3.3 0 0 0 6.6 0C8.3 29.5 6 27 5 25Z" fill="currentColor"/>
   <circle cx="5" cy="32" r="1.2" fill="white" stroke-width=".8"/>
  </svg>`)
 mark.setAttribute('aria-hidden','true')
 mark.hidden=true
 area.append(mark)
 let last=null
 function hide(){
  mark.hidden=true
  board.classList.remove('artHot')
 }
 function clear(){last=null;hide()}
 function refresh(){
  if(!last)return
  const mode=tool()
  if(!mode)return hide()
  const fill=mode.kind==='fill'
  // The first matrix column gives the scale even on a rotated or mirrored canvas.
  const m=mode.matrix,d=fill?0:mode.size*Math.hypot(m.a,m.b)
  let x,y
  if(mode.tip){
   const p=m.transformPoint(mode.tip)
   x=p.x+(mode.centered?area.clientWidth/2:0)
   y=p.y+(mode.centered?area.clientHeight/2:0)
  }else{
   const r=area.getBoundingClientRect()
   x=last.clientX-r.left-area.clientLeft
   y=last.clientY-r.top-area.clientTop
  }
  if(mark.dataset.tool!==mode.kind)mark.dataset.tool=mode.kind
  mark.classList.toggle('tiny',!fill&&d<4)
  if(fill)mark.style.color=mode.color
  mark.style.width=mark.style.height=d+'px'
  mark.style.transform='translate3d('+(x-d/2)+'px,'+(y-d/2)+'px,0)'
  mark.hidden=false
  board.classList.add('artHot')
 }
 function point(e){
  if(e.pointerType==='touch'&&e.type!=='pointerdown'&&e.type!=='pointermove')return clear()
  last={clientX:e.clientX,clientY:e.clientY}
  refresh()
 }
 for(const type of ['pointerenter','pointermove','pointerdown','pointerup'])board.addEventListener(type,point)
 for(const type of ['pointerleave','pointercancel'])board.addEventListener(type,clear)
 window.addEventListener('blur',clear)
 window.addEventListener('keydown',refresh)
 area.addEventListener('wheel',refresh,{passive:true})
 new ResizeObserver(refresh).observe(area)
 return {clear,refresh,point}
}

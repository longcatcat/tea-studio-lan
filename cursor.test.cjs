'use strict'
const {test}=require('node:test')
const assert=require('node:assert/strict')
const fs=require('node:fs')
const vm=require('node:vm')
const source=fs.readFileSync(require.resolve('./tool-cursor.js'),'utf8')

// Simulate only the pointer and layout interfaces. No network or browser is needed.
function fixture(){
 const target=()=>({listeners:{},addEventListener(k,f){this.listeners[k]=f}})
 const window=target(),area=target(),board=target()
 const mark={style:{},dataset:{},setAttribute(){}}
 for(const element of [mark,board]){
  const classes=new Set()
  element.classList={add:k=>classes.add(k),remove:k=>classes.delete(k),contains:k=>classes.has(k),
   toggle:(k,on)=>on?classes.add(k):classes.delete(k)}
 }
 Object.assign(area,{clientWidth:600,clientHeight:400,clientLeft:1,clientTop:2,
  getBoundingClientRect:()=>({left:20,top:10}),append(child){assert.equal(child,mark)}})
 const env={el:()=>mark,window,ResizeObserver:class{observe(){}}}
 vm.runInNewContext(source,env)
 const mode={kind:'pen',matrix:{a:1,b:0},size:20}
 const cursor=env.makeArtCursor(area,board,()=>mode.enabled===false?null:mode)
 return {mark,area,window,board,mode,cursor,move(){board.listeners.pointermove({clientX:101,clientY:92,pointerType:'mouse'})}}
}

test('pen and eraser share a center and follow zoom, rotation and mirroring',()=>{
 const {move,mode,mark,board,area,window}=fixture()
 move()
 assert.equal(board.classList.contains('artHot'),true)
 assert.equal(mark.dataset.tool,'pen')
 assert.equal(mark.style.width,'20px')
 assert.equal(mark.style.transform,'translate3d(70px,70px,0)')
 mode.kind='erase';window.listeners.keydown()
 assert.equal(mark.dataset.tool,'erase')
 for(const [a,b] of [[2,0],[0,-2],[-2,0],[1.2,1.6]]){
  mode.matrix={a,b};area.listeners.wheel()
  assert.equal(mark.style.width,'40px')
  assert.equal(mark.style.height,'40px')
  assert.equal(mark.style.transform,'translate3d(60px,60px,0)')
 }
})

test('a pressure-adjusted stroke follows its smoothed tip in both workspaces',()=>{
 const {mode,mark,move}=fixture()
 mode.tip={x:45,y:18};mode.matrix.transformPoint=p=>p;mode.size=2
 move()
 assert.equal(mark.style.width,'2px')
 assert.equal(mark.classList.contains('tiny'),true)
 assert.equal(mark.style.transform,'translate3d(44px,17px,0)')
 mode.centered=true;mode.size=8;move()
 assert.equal(mark.classList.contains('tiny'),false)
 assert.equal(mark.style.transform,'translate3d(341px,214px,0)')
})

test('fill uses selected color and a fixed hotspot; other modes restore normal pointer',()=>{
 const {mode,mark,move,board,window}=fixture()
 mode.kind='fill';mode.color='#00aabb';move()
 assert.equal(mark.dataset.tool,'fill')
 assert.equal(mark.style.color,mode.color)
 assert.equal(mark.style.transform,'translate3d(80px,80px,0)')
 mode.enabled=false;window.listeners.keydown()
 assert.equal(mark.hidden,true)
 assert.equal(board.classList.contains('artHot'),false)
 mode.enabled=true;window.listeners.keydown()
 assert.equal(mark.hidden,false)
 board.listeners.pointerleave();window.listeners.keydown()
 assert.equal(mark.hidden,true)
})

test('touch release, cancel and loss of focus leave no mark',()=>{
 const {cursor,move,mark,window,board}=fixture()
 cursor.point({type:'pointerdown',pointerType:'touch',clientX:68,clientY:36})
 assert.equal(mark.hidden,false)
 cursor.point({type:'pointerup',pointerType:'touch'})
 assert.equal(mark.hidden,true)
 move();board.listeners.pointercancel()
 assert.equal(mark.hidden,true)
 move();window.listeners.blur()
 assert.equal(mark.hidden,true)
})

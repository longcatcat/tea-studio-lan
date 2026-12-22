'use strict'
const test=require('node:test')
const assert=require('node:assert/strict')
const vm=require('node:vm')
const fs=require('node:fs')
const source=fs.readFileSync(require.resolve('./canvas-controls.js'),'utf8')
const {rgbHex,hexRGB,movePaper,turnPaper}=vm.runInNewContext(source+'\n;({rgbHex,hexRGB,movePaper,turnPaper})')
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-7,a+' vs '+b)
const zero={angle:0,zoom:1,x:0,y:0}

test('two-finger pan, pinch, rotation, seam crossing and mirror',()=>{
 const a={x:10,y:20,distance:100,degrees:179}
 const p=movePaper(zero,a,{...a,x:30,y:12})
 near(p.x,20);near(p.y,-8);near(p.angle,0);near(p.zoom,1)
 const z=movePaper(zero,a,{...a,distance:200,degrees:269})
 near(z.angle,90);near(z.zoom,2);near(z.x,50);near(z.y,0)
 near(movePaper(zero,a,{...a,degrees:-179}).angle,2)
 near(movePaper(zero,a,{...a,distance:10000}).zoom,10)
 near(movePaper(zero,a,{...a,distance:10}).zoom,.25)
 near(movePaper(zero,a,{...a,distance:1,degrees:90}).angle,0)
 near(turnPaper({...zero,mirror:-1},30).angle,-30)
 near(turnPaper({...zero,angle:179},4).angle,-177)
})

test('mobile editor synchronizes channels, validates drafts and changes paint only on confirmation',()=>{
 const entry=()=>({style:{setProperty(k,v){this[k]=v}},value:''})
 const numbers=[entry(),entry(),entry()],sliders=[entry(),entry(),entry()]
 const preview=[entry(),entry()],form={},hex=entry(),picker=entry(),submit={},cancel={},warning={}
 const fields={form,'.colorHex input':hex,'input[type=color]':picker,'[type=submit]':submit,
  '.colorWarning':warning,'.colorCancel':cancel,'.rgbLine input[type=text]':numbers,
  'input[type=range]':sliders,'.colorCompare span':preview}
 const dialog={querySelector:s=>fields[s],querySelectorAll:s=>fields[s],setAttribute(){},
  style:{setProperty(){}},showModal(){},close(){this.onclose()},remove(){}}
 const calls=[]
 const control={value:'#314457',isConnected:true,dispatchEvent:e=>calls.push(e.type)}
 const env={Event,document:{body:{append(){}}},el:()=>dialog}
 vm.runInNewContext(source,env)
 env.openColorEditor(control)
 assert.equal(hex.value,'#314457')
 assert.equal(sliders[0].style['--start'],'#004457')
 assert.equal(sliders[0].style['--end'],'#ff4457')
 assert.deepEqual(numbers.map(n=>+n.value),[49,68,87])
 sliders[0].value='255';sliders[0].oninput()
 assert.equal(hex.value,'#FF4457')
 numbers[1].value='256';numbers[1].oninput()
 assert.equal(submit.disabled,true)
 form.onsubmit({preventDefault(){}})
 assert.equal(control.value,'#314457')
 numbers[1].value='0';numbers[1].oninput()
 assert.equal(hex.value,'#FF0057')
 cancel.onclick()
 assert.equal(control.value,'#314457')
 env.openColorEditor(control)
 hex.value='3a8fce';hex.oninput()
 assert.deepEqual(numbers.map(n=>+n.value),[58,143,206])
 assert.deepEqual(sliders.map(n=>+n.value),[58,143,206])
 form.onsubmit({preventDefault(){}})
 assert.equal(control.value,'#3a8fce')
 assert.deepEqual(calls,['input','change'])
})

test('RGB accepts 0 through 255 and round-trips pasted hex',()=>{
 for(let i=0;i<256;i++){
  const color=[i,255-i,15]
  assert.deepEqual([...hexRGB(rgbHex(color))],color)
 }
 assert.equal(rgbHex(['0','128','255']),'#0080ff')
 assert.equal(rgbHex(hexRGB('  0080FF  ')),'#0080ff')
 for(const bad of ['-1','','2.5','256','2e2','0xf'])assert.equal(rgbHex([bad,0,0]),null)
 for(const bad of ['#fff','##aabbcc','red','<b>','12345g'])assert.equal(hexRGB(bad),null)
})

function desk(){
 const emitter=()=>({listeners:{},addEventListener(name,fn){this.listeners[name]=fn}})
 const win=emitter(),root=emitter(),area=emitter()
 let v={...zero},stroke=null,ink=0,aborted=0,tap=false,presses=0,enabled=true
 const board={
  setPointerCapture(){},
  onpointerdown(e){presses++;stroke=e.pointerId},
  onpointermove(){},onpointerup(){ink++;stroke=null}
 }
 Object.assign(area,{getBoundingClientRect:()=>({left:0,top:0,width:400,height:300}),
  classList:{add(){},remove(){}},contains:()=>true,setPointerCapture(){}})
 const env={window:win,document:{elementFromPoint:()=>board,querySelector:()=>null}}
 vm.runInNewContext(source,env)
 env.canvasNavigation({area,board,root,cursor:{clear(){},point(){}},
  ready:()=>enabled,ignore:()=>false,pan:()=>false,penOnly:()=>false,
  strokeId:()=>stroke,cancelStroke:()=>{aborted++;stroke=null},tapOnly:()=>tap,
  read:()=>v,apply:value=>{v=value}})
 return {
  key:(type,editing=false)=>win.listeners[type]({key:'r',target:{closest:()=>editing},preventDefault(){}}),
  send(type,id,x,y,kind='touch'){
   let stopped=false
   root.listeners[type]({pointerType:kind,type,pointerId:id,target:board,clientX:x,clientY:y,
    preventDefault(){},stopImmediatePropagation(){stopped=true}})
   return stopped
  },
  state:()=>({v,stroke,ink,aborted,presses}),blur:()=>win.listeners.blur(),
  tapOnly(){tap=true},disable(){enabled=false}
 }
}
test('two fingers cancel provisional ink and do not fill the page or leave a stray dot',()=>{
 for(const tapOnly of [true,false]){
  const d=desk()
  if(tapOnly)d.tapOnly()
  d.send('pointerdown',1,100,150)
  d.send('pointermove',1,125,150)
  d.send('pointerdown',2,275,150)
  d.send('pointermove',2,200,225)
  d.send('pointermove',1,200,75)
  near(d.state().v.angle,90)
  near(d.state().v.zoom,1)
  d.send('pointerup',2,200,225)
  d.send('pointermove',1,180,120)
  d.send('pointerup',1,180,120)
  assert.equal(d.state().ink,0)
  assert.equal(d.state().aborted,tapOnly?0:1)
  assert.equal(d.state().presses,tapOnly?0:1)
  d.send('pointerdown',3,220,150);d.send('pointerup',3,220,150)
  assert.equal(d.state().ink,1)
 }
})
test('hold R without a mouse button, release, blur, and protect typing and locked views',()=>{
 const d=desk()
 const move=x=>d.send('pointermove',1,x,60,'mouse')
 move(50)
 d.key('keydown',true);assert.equal(move(100),false)
 d.key('keydown');assert.equal(move(200),true)
 near(d.state().v.angle,50)
 move(150);near(d.state().v.angle,25)
 assert.equal(d.send('pointerdown',1,150,60,'mouse'),true)
 d.key('keyup');assert.equal(move(400),false)
 d.key('keydown');d.blur();assert.equal(move(200),false)
 d.disable();d.key('keydown');assert.equal(move(300),false)
 near(d.state().v.angle,25)
})

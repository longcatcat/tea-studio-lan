'use strict'
const {clean,key}=require('./guess-list.js')
// Each seat holds a different chain. Rotate the remaining seats together so
// that a departed player can't stall the table or expose an unfinished page.
module.exports=function relay({players,set,finish,changed,newPaper,deck,loops,duration}){
 const chains=[]
 let step='pick',round=1
 function begin(next,time){
  step=next
  for(const a of players())a.ready=false
  set(step,time)
 }
 function start(){
  for(const a of players()){
   const chain={number:chains.length+1,pages:[]}
   a.chain=chain;chains.push(chain)
   a.hand=deck.take(3);a.swapped=false
  }
  begin('pick',20000)
 }
 function rotate(){
  const seats=players(),held=seats.map(a=>a.chain)
  for(const [i,a] of seats.entries())a.chain=held[(i+held.length-1)%held.length]
 }
 function choose(a,n){
  const item=a.hand[n]
  a.chain.title=item.word
  deck.use(item)
  a.hand=[];a.ready=true
 }
 function next(){
  if(step==='paint'){
   for(const a of players())a.chain.pages.at(-1).paper.seal()
   rotate()
   begin('caption',30000)
   return
  }
  if(step==='pick'){
   for(const a of players())if(!a.ready)choose(a,0)
  }else{
   if(round===loops)return finish('接龙完成')
   round++;rotate()
  }
  for(const a of players()){
   const chain=a.chain
   const word=chain.pages.length?(chain.pages.at(-1).guess||'自由发挥'):chain.title
   chain.pages.push({chain:chain.number,round,author:a.name,word,paper:newPaper()})
  }
  begin('paint',duration*1000)
 }
 function check(){
  if(players().every(a=>a.ready))next()
 }
 function action(a,m){
  if(a.ready)return '已经提交，等其他人完成吧'
  const page=a.chain.pages.at(-1)
  if(step==='pick'){
   if(m.op==='swap'&&deck.reroll&&!a.swapped){
    a.hand=deck.take(3,a.hand);a.swapped=true;changed();return
   }
   if(m.op!=='pick'||!Number.isInteger(m.index)||!a.hand[m.index]||!!m.swapped!==a.swapped)return '请从当前的三个词中选一个'
   choose(a,m.index)
  }else if(step==='paint'){
   if(m.op!=='done')return page.paper.draw(m)
   if(!page.paper.hasInk())return '先画几笔再交画吧'
   a.ready=true;page.paper.seal()
  }else{
   if(m.op!=='caption'||typeof m.text!=='string'||m.text.length>64||!key(m.text))return '请用 1～64 个字描述这幅画'
   page.guess=clean(m.text);page.guesser=a.name;a.ready=true
  }
  changed();check()
 }
 function view(a,state){
  state.turn=round;state.total=loops
  if(!a)return
  const page=a.chain.pages.at(-1)
  if(step==='pick'){
   if(a.ready)state.answer=a.chain.title
   else{
    state.choices=a.hand.map(w=>[w.word,w.theme])
    state.canSwap=deck.reroll&&!a.swapped;state.swapped=a.swapped
   }
   return
  }
  if(step==='paint')state.answer=page.word
  if(step==='caption'&&a.ready)state.caption=page.guess
  return page.paper
 }
 function archive(){
  const pages=chains.flatMap(c=>c.pages)
  for(const page of pages)page.paper.seal()
  return pages
 }
 return {start,action,next,check,view,archive}
}

'use strict'
// Serial numbers are unique across players, turns, and pages of the album.
module.exports=function board(nextID){
 let version=nextID(),parts=[],starts=[],redo=[],pointCount=0,sealed=false
 function clear(){
  version=nextID();parts=[];starts=[];redo=[];pointCount=0
 }
 // An append contains a short polyline. The first part marks an undo boundary.
 // After undo/redo/clear a new version forces an authoritative board refresh.
 function draw(m){
  if(m.op==='clear'){clear();return}
  if(m.op==='undo'){
   if(!starts.length)return
   const cut=parts.splice(starts.pop())
   for(const part of cut)pointCount-=part.pts.length
   redo.push(cut);version=nextID();return
  }
  if(m.op==='redo'){
   if(!redo.length)return
   const restored=redo.pop()
   starts.push(parts.length)
   for(const part of restored){parts.push(part);pointCount+=part.pts.length}
   version=nextID();return
  }
  if(m.op!=='ink')return '暂时无法这样操作'
  const {start,color,width,pts,seq}=m
  if(!Number.isSafeInteger(seq)||seq<0||typeof start!=='boolean'||!start&&!parts.length||
   !Number.isInteger(width)||width<1||width>64||typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)||
   !Array.isArray(pts)||pts.length<2||pts.length>1024||pts.length%2||
   !pts.every((n,i)=>Number.isInteger(n)&&n>=0&&n<=(i%2?750:1200)))return '笔迹数据有误，请重新落笔'
  if(parts.length>=8000||pointCount+pts.length>160000||start&&starts.length>=800)return '本题画板已满，可以撤销或清空后再画'
  if(start)starts.push(parts.length)
  parts.push({color,width,pts,seq});pointCount+=pts.length;redo=[]
 }
 function delta(seen){
  const at=seen.version===version&&Number.isInteger(seen.count)&&seen.count>=0&&seen.count<=parts.length?seen.count:0
  if(seen.version!==version||at!==parts.length||seen.count!==at){
   return {version,at,parts:parts.slice(at),undo:starts.length>0,redo:redo.length>0}
  }
 }
 return {draw:m=>sealed?'画作已提交':draw(m),delta,hasInk:()=>parts.length>0,
  seal(){sealed=true;starts=[];redo=[]}}
}

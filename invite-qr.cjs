// Fixed QR version 3-L, byte mode, mask 0. Only used for short ASCII LAN URLs.
module.exports=function inviteQR(url){
 const bytes=Buffer.from(url)
 if(bytes.length>53)throw Error('邀请链接过长')
 const data=[0x40|(bytes.length>>4)]
 let carry=bytes.length<<4
 for(const b of bytes){data.push((carry|(b>>4))&255);carry=b<<4}
 data.push(carry&255)
 for(let n=0;data.length<55;n++)data.push(n%2?17:236)
 // One Reed–Solomon block with 15 parity bytes over GF(256).
 function mul(x,y){
  let v=0
  for(;y;y>>=1){if(y&1)v^=x;x=x&128?(x<<1)^285:x<<1}
  return v
 }
 let gen=[1],alpha=1
 for(let k=0;k<15;k++){
  const next=[...gen,0]
  gen.forEach((v,i)=>next[i+1]^=mul(v,alpha))
  gen=next;alpha=mul(alpha,2)
 }
 const rem=data.concat(Array(15).fill(0))
 for(let i=0;i<55;i++){
  const v=rem[i]
  gen.forEach((g,j)=>rem[i+j]^=mul(v,g))
 }
 const words=data.concat(rem.slice(55))
 const a=Array.from({length:29},()=>Array(29).fill(null))
 function target(cx,cy,r){
  for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
   const d=Math.max(Math.abs(x),Math.abs(y))
   if(a[cy+y]&&cx+x>=0&&cx+x<29)a[cy+y][cx+x]=r===4?d!==4&&d!==2:d!==1
  }
 }
 target(3,3,4);target(25,3,4);target(3,25,4);target(22,22,2)
 for(let i=8;i<=20;i++)a[i][6]=a[6][i]=!(i%2)
 const format=i=>!!(0x77c4&(1<<i))
 for(let i=0;i<15;i++){
  a[i<6?i:i<8?i+1:i+14][8]=format(i)
  a[8][i<8?28-i:i===8?7:14-i]=format(i)
 }
 a[21][8]=true
 let up=true,bit=0
 for(let right=28;right>0;right-=2){
  if(right===6)right--
  for(let j=0;j<29;j++){
   const y=up?28-j:j
   for(const x of [right,right-1])if(a[y][x]===null){
    const dark=!!(words[bit>>3]&(128>>(bit%8)))
    a[y][x]=dark!==((x+y)%2===0);bit++
   }
  }
  up=!up
 }
 return a.map(row=>row.map(Number).join(''))
}

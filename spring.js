// Extend the existing workspace without changing saved drawings or account keys.
const icons={
 home:'M3 10L12 3 21 10V21H15V14H9V21H3Z',
 gallery:'M3 4H21V20H3ZM3 17L9 11 14 16 17 13 21 17M15 8H16',
 new:'M15 5L19 9M4 20L9 19 22 6 18 2 5 15Z',
 join:'M12 3H21V21H12M3 12H16M11 7L16 12 11 17',
 pen:'M9 15C10 11 18 2 22 2 22 6 14 14 10 16M9 15Q4 13 4 18L2 21Q12 22 10 16Z',
 eraser:'M3 14L14 3Q15 2 16 3L22 9 11 20H8ZM8 9L16 17M10 20H22',
 pan:'M6 12V6Q8 3 10 6V12 3Q12 1 14 3V12 5Q16 3 18 5V12 8Q21 6 21 10V15Q21 22 14 22H11Q8 22 5 17L2 12Q2 9 6 12Z',
 picker:'M14 7L19 2 22 5 17 10M11 6L18 13M12 8L4 16 3 21 8 20 16 12',
 undo:'M9 5L3 11 9 17M3 11H14Q22 11 21 20',redo:'M15 5L21 11 15 17M21 11H10Q2 11 3 20',
 clear:'M3 6H21M6 6L7 21H17L18 6M9 6V3H15V6M10 10V17M14 10V17',
 focus:'M3 9V3H9M15 3H21V9M21 15V21H15M9 21H3V15'
}
function mark(id){
 return '<svg aria-hidden="true" class="symbol" viewBox="0 0 24 24"><path d="'+icons[id]+'"/></svg>'
}
function el(tag,cls,html){
 const e=document.createElement(tag);e.className=cls;e.innerHTML=html;return e
}
const intro=document.querySelector('.intro')
intro.querySelector('small').textContent='✿　黑骑舞动漫社　/　ART CLUB'
intro.querySelector('h1').innerHTML='一起画画吧<span>！</span>'
intro.querySelector('p').textContent='把喜欢的世界，画进今天的晴空。'
$('new').textContent='开始自由绘画'
$('new').insertAdjacentHTML('beforeend','　→')
document.querySelectorAll('#rooms .card svg').forEach((svg,i)=>{
 svg.replaceWith(el('div','cover','<i>0'+(i+1)+'</i>'))
})
const studio=$('studio'), tools=studio.querySelector('.tools'), row=studio.querySelector('.row')
const side=el('aside','paint','<strong>调色台</strong><div class="colorline"><output id="hex"></output></div><div id="tone"><i></i></div><input id="hue" type="range" aria-label="色相" min="0" max="359"><div class="brush"><b>笔尖大小</b><output id="px"></output></div><div class="presets"></div><details open><summary>绘画参考</summary><button id="refButton">＋ 选择本机图片</button><input type="file" accept="image/png,image/jpeg,image/webp" id="refFile" hidden><img id="reference" alt="绘画参考图" hidden><button id="removeRef" hidden>移除参考图</button></details>')
const focusBtn=el('button','','专注');focusBtn.id='focus';row.append(focusBtn)
const footer=el('div','foot','')
studio.append(side,footer)
footer.append($('info'),studio.querySelector('.zoom'))
side.querySelector('.colorline').prepend($('color'))
$('hue').after($('palette'));side.querySelector('.brush').after($('size'))
tools.querySelector('label').remove()
for(const id in icons)$(id).insertAdjacentHTML('afterbegin',mark(id))
$('pan').lastChild.textContent='移动'
for(const c of ['#ffffff','#feb7c2','#ffe3aa','#93e3df','#b4cffa','#d4c2fa']){
 const b=el('button','','');b.title=c;b.style.background=c
 b.onclick=()=>{$('color').value=c;if(!bucketMode)tool(false)}
 $('palette').append(b)
}
let hue=0,sat=0,val=0
function displayColor(){
 $('hex').value=$('color').value.toUpperCase()
 $('tone').style.backgroundColor='hsl('+hue+' 100% 50%)'
 const dot=$('tone').firstChild
 dot.style.left=sat*100+'%';dot.style.top=(1-val)*100+'%'
 $('hue').value=hue
}
function fromColor(){
 let [r,g,b]=$('color').value.slice(1).match(/../g).map(v=>parseInt(v,16)/255)
 val=Math.max(r,g,b)
 const diff=val-Math.min(r,g,b)
 sat=val?diff/val:0
 if(diff)hue=((val===r?(g-b)/diff:val===g?2+(b-r)/diff:4+(r-g)/diff)*60+360)%360
 displayColor()
}
function setHSV(){
 const channel=n=>{
  const k=(n+hue/60)%6
  return Math.round(255*val*(1-sat*Math.max(0,Math.min(k,4-k,1)))).toString(16).padStart(2,'0')
 }
 $('color').value='#'+[5,3,1].map(channel).join('')
 if(!bucketMode)tool(false);displayColor()
}
$('hue').oninput=()=>{hue=+$('hue').value;setHSV()}
const tone=$('tone')
tone.onpointerdown=e=>{tone.setPointerCapture(e.pointerId);tone.onpointermove(e)}
tone.onpointermove=e=>{
 if(!tone.hasPointerCapture(e.pointerId))return
 const r=tone.getBoundingClientRect(),clamp=n=>Math.min(1,Math.max(0,n))
 sat=clamp((e.clientX-r.x)/r.width);val=1-clamp((e.clientY-r.y)/r.height);setHSV()
}
$('color').addEventListener('input',fromColor)
$('palette').addEventListener('click',fromColor)
canvas.addEventListener('pointerdown',fromColor)
fromColor()
function sizeLabel(){$('px').value=$('size').value+' px'}
$('size').oninput=sizeLabel;sizeLabel()
for(const width of [2,6,14,28,56]){
 const b=el('button','','<i style="width:'+Math.sqrt(width)*3+'px"></i>')
 b.title=width+' px';b.onclick=()=>{$('size').value=width;sizeLabel()}
 side.querySelector('.presets').append(b)
}
function focusMode(on){
 studio.classList.toggle('zen',on);focusBtn.lastChild.textContent=on?'还原':'专注'
}
focusBtn.onclick=()=>focusMode(!studio.classList.contains('zen'))
new MutationObserver(()=>{if(studio.hidden)focusMode(false)}).observe(studio,{attributes:true,attributeFilter:['hidden']})
const shortcuts={g:'bucket',b:'pen',e:'eraser',i:'picker',h:'pan',f:'focus'}
for(const [k,id] of Object.entries(shortcuts))$(id).title=$(id).textContent+' ('+k.toUpperCase()+')'
window.addEventListener('keydown',e=>{
 if(studio.hidden||e.isComposing||document.querySelector('dialog[open]')||e.ctrlKey||e.altKey||e.metaKey||e.target.matches('input,textarea,select'))return
 if(e.key==='Escape')focusMode(false)
 const id=shortcuts[e.key.toLowerCase()]
 if(id&&!e.repeat)$(id).click()
 if(e.key==='['||e.key===']'){$('size').value=+$('size').value+(e.key==='['?-1:1);sizeLabel()}
})
$('refButton').onclick=()=>$('refFile').click()
function removeRef(){
 const img=$('reference')
 if(img.src)URL.revokeObjectURL(img.src)
 img.removeAttribute('src');img.hidden=$('removeRef').hidden=true;$('refFile').value=''
}
$('removeRef').onclick=removeRef
$('refFile').onchange=()=>{
 const f=$('refFile').files[0];if(!f)return
 removeRef()
 const img=$('reference')
 img.onerror=()=>{removeRef();alert('图片读取失败，请选择 PNG、JPEG 或 WebP。')}
 img.src=URL.createObjectURL(f);img.hidden=$('removeRef').hidden=false
}
new MutationObserver(()=>{if(studio.hidden)removeRef()}).observe(studio,{attributes:true,attributeFilter:['hidden']})



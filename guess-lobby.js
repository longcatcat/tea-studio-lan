// Three rule sets use the same table and the same host-only library.
const guessModes={
 classic:{name:'经典抢猜',line:'一人画，大家抢答',time:60,tip:'猜中得 10～20 分，每猜中一人画手得 5 分。',art:'<path d="M5 29 10 17 29 2l7 8-19 17Z" fill="#ffc251"/><path d="m10 17 7 10M24 6l8 8M9 34h24"/>'},
 relay:{name:'画猜接龙',line:'同时开画，轮流传给下一位',time:90,tip:'只看上一棒的画或词。全员交卷后传递，最后一起看故事怎么变。',art:'<rect x="4" y="8" width="19" height="24" rx="4" fill="#a7e5d3"/><rect x="16" y="5" width="19" height="24" rx="4" fill="#fff"/><path d="M20 23l5-5 4 4 3-3M26 12h1M8 4l3-2m-1 35h17l-3-3"/>'},
 comic:{name:'三格漫画',line:'画出故事，四选一猜标题',time:120,tip:'从左往右画三格。开猜后每人只能选一次，全部交卷后揭晓得分。',art:'<rect x="3" y="7" width="34" height="25" rx="4" fill="#ffc6ac"/><path d="M13 7v25M25 7v25M7 23l2-4m8 4 4-6m8 6 4-6M16 4l-2-3M23 4l2-3"/>'}
}
const guessLobbyMarkup=`
 <div id="gLobby">
  <div class="gModes">
   <div class="gLead"><div><small>黑骑舞动漫社</small><h3>今天怎么玩？</h3></div><svg class="gDoodle" viewBox="0 0 330 164" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
     <path d="M30 124 Q-5 66 65 38 T143 75 Q174 139 230 92 T311 44" stroke="#79c2ac" stroke-width="2.8" stroke-dasharray="5 9"/>
     <g stroke="#214b54" stroke-width="3.4">
      <path d="M103 73 95 31q-1-9 7-5l30 18q18-6 36 0l29-18q6-3 6 4l-6 43" fill="#fff9e9"/>
      <path d="M104 69q15-4 28 4m33 0q12-8 26-4" stroke-width="4"/>
      <path d="M143 74q6 8 12 0" stroke-width="3"/>
      <path d="M200 91c41-20 46 31-4 28" stroke-width="12" stroke="#214b54"/><path d="M200 91c41-20 46 31-4 28" stroke-width="5" stroke="#fffdf5"/>
      <path d="M83 84h126q-3 54-43 56h-40q-38-3-43-56Z" fill="#50c5ac"/>
      <path d="M107 116q9 12 19 12" stroke="#b8f3dc" stroke-width="6"/>
      <path d="M89 143h119M132 143h43" stroke="#214b54"/>
      <path d="M225 38q2-26 33-25t31 24q-1 29-35 26l-16 9 2-13q-17-5-15-21Z" fill="#ffcf73"/>
      <path d="M250 31c1-10 18-9 16 0q-1 5-7 7l-1 4m0 8h.1" stroke-width="4.6"/>
      <path d="m47 49 21 62-2 17-12-12-21-62Z" fill="#ff946c"/><path d="m54 116 14-5M43 70l11-4"/>
     </g>
     <path d="m280 91 5 12 12 5-12 5-5 12-5-12-12-5 12-5ZM60 11l3 7 7 3-7 3-3 7-3-7-7-3 7-3Z" fill="#ffae56"/>
     <circle cx="252" cy="137" r="5" fill="#eb8566"/><circle cx="19" cy="82" r="4" fill="#3ba696"/>
    </svg></div>
   <div id="gModes"></div>
   <p id="gRule"></p>
  </div>
  <div class="gSetup">
   <div class="gHeading"><h3 id="gLobbyTitle"></h3><button id="gInvite">邀请设备</button></div>
   <p id="gLobbyTip"></p><div id="gPlayers"></div>
   <div id="gGuestSettings"></div>
   <div id="gOptions">
    <div class="gHeading"><b>本局题库</b><button id="gBrowse">浏览 / 导入题库</button></div>
    <select id="gTopic" aria-label="选择题库"></select>
    <div id="gFilters">
     <button data-range="all">不限字数</button><button data-range="short">1～3 字</button><button data-range="long">4 字以上</button>
    </div>
    <div class="gPair">
     <label><span id="gTimeLabel">每题时间</span><select id="gDuration"><option value="30">30 秒</option><option value="45">45 秒</option><option value="60">60 秒</option><option value="90">90 秒</option><option value="120">120 秒</option><option value="180">180 秒</option></select></label>
     <label>每人画几次<select id="gLoops"><option value="1">1 次</option><option value="2">2 次</option><option value="3">3 次</option></select></label>
    </div>
    <div class="gHeading"><small id="gAvailable"></small><label id="gHintControl"><input type="checkbox" id="gHints" checked>倒计时提示</label></div>
   </div>
   <button class="gMain" id="gEnter"></button>
  </div>
 </div>
 <dialog id="gBook" aria-labelledby="gBookTitle">
  <div class="gHeading"><h3 id="gBookTitle">选择题库</h3><button id="gBookClose">返回</button></div>
  <div id="gTabs"></div>
  <div id="gBuiltins">
   <input autocomplete="off" type="search" id="gFind" placeholder="搜索题库名称" aria-label="搜索题库名称">
   <div id="gCards"></div>
  </div>
  <div id="gCustom" hidden>
   <div class="gHeading"><button id="gFileButton">选择本机文件</button><small>TXT / JSON / CSV</small></div>
   <input id="gFile" type="file" accept=".txt,.json,.csv" hidden>
   <select id="gImportTheme" aria-label="选择导入的题单" hidden></select>
   <p>每行一题，用 / 分隔别名。社区投稿请先检查内容，开局时只发送选中的题单给本机房间。</p>
   <textarea id="gDraft" rows="8" aria-label="自定义题库" placeholder="大熊猫/熊猫&#10;柠檬茶&#10;小狗/狗狗&#10;摩天轮"></textarea>
   <div class="gHeading"><small id="gDraftStatus" role="status"></small><button id="gApply" class="gMain">使用这份题库</button></div>
  </div>
 </dialog>`

function guessLobby({local,emit,person,meIn}){
 const topic=$('gTopic'),loops=$('gLoops'),time=$('gDuration'),hints=$('gHints'),book=$('gBook')
 let state,offline,mode='classic',range='all',activeTab,lists=[],rows=[],draft=[],initialized=false
 const custom=()=>topic.value==='自定义'
 const comic=()=>mode==='comic'
 const required=()=>comic()?4:3
 function button(content,click){
  const b=el('button','','')
  b.textContent=content;b.onclick=click
  return b
 }
 function config(){
  return {mode,topic:topic.value,range,duration:+time.value,loops:+loops.value,hints:hints.checked}
 }
 function packs(){
  return state.catalog.filter(d=>d.comic===comic())
 }
 function fill(selected){
  topic.replaceChildren()
  const groups=new Map()
  for(const d of packs()){
   if(!groups.has(d.group)){
    const group=el('optgroup','','');group.label=d.group
    groups.set(d.group,group);topic.append(group)
   }
   groups.get(d.group).append(new Option(d.theme+' · '+d.count+' 题',d.theme))
  }
  topic.add(new Option(rows.length?'自定义 · '+rows.length+' 题':'＋ 自定义或导入题库','自定义'))
  if([...topic.options].some(o=>o.value===selected))topic.value=selected
 }
 function update(){
  draw()
  if(local&&state.phase==='lobby'&&!offline)emit('setup',config())
 }
 for(const [type,spec] of Object.entries(guessModes)){
  const b=el('button','gMode','<svg aria-hidden="true" viewBox="0 0 40 40" fill="none" stroke="#234958" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">'+spec.art+'</svg><span><b>'+spec.name+'</b><small>'+spec.line+'</small></span><i></i>')
  b.dataset.mode=type
  b.onclick=()=>{
   if(!local||mode===type)return
   const same=comic()===(type==='comic')
   mode=type;time.value=spec.time
   if(!same){fill();range='all'}
   loops.value=mode==='relay'&&state.players.length>2?'2':'1'
   update()
  }
  $('gModes').append(b)
 }
 for(const b of $('gFilters').children)b.onclick=()=>{range=b.dataset.range;update()}
 let previous
 topic.onchange=()=>{
  if(custom()&&!rows.length){topic.value=previous;open('自定义');return}
  range='all';update()
 }
 loops.onchange=time.onchange=hints.onchange=update
 $('gEnter').onclick=()=>{
  if(!local)return emit('join')
  const start=state.phase==='lobby'
  emit(start?'start':'open',{...config(),rows:start&&custom()?rows:undefined})
 }
 function draw(){
  const {players,phase,paused,canPlay}=state,empty=phase==='idle',joined=!!meIn()
  if(!local)mode=state.mode
  for(const b of $('gModes').children){
   b.setAttribute('aria-pressed',String(b.dataset.mode===mode));b.disabled=!local
  }
  $('gRule').textContent=guessModes[mode].tip
  $('gLobbyTitle').textContent=empty?(local?'准备开桌':'等待开桌'):'候场区 · '+players.length+' 人'
  $('gPlayers').replaceChildren(...players.map(p=>person(p)))
  $('gPlayers').hidden=empty
  $('gOptions').hidden=$('gInvite').hidden=!local
  $('gGuestSettings').hidden=local||empty
  $('gGuestSettings').textContent=state.topic+' · '+state.duration+' 秒 · 每人画 '+state.loops+' 次'
  $('gLobbyTip').textContent=paused?'画室已暂停，请等待房主恢复。':
   !canPlay?'当前为旁观或只读状态。开局后可以在这里观战。':
   empty?(local?'两人就能玩，开桌后会通知画室里的朋友。':'房主开桌后，点「加入游戏」和大家一起玩。'):
   joined?(local?(mode==='relay'?'每人起一条接龙，三人以上可以传多轮。':'按加入顺序轮流画，房主先画。'):'已就位，等房主开始游戏。'):'加入后一起玩，也可以留在这里观战。'
  const b=$('gEnter')
  b.disabled=offline||!canPlay||paused||(local?!empty&&players.length<2:empty||joined)
  if(!local){
   b.textContent=empty?'等待房主开桌':joined?'已加入，等待开始':canPlay?'加入游戏':'已在观战席'
   return
  }
  previous=topic.value
  const pair=mode==='relay'&&players.length<=2
  for(const opt of loops.options)opt.disabled=pair&&opt.value!=='1'
  if(pair)loops.value='1'
  $('gTimeLabel').textContent=mode==='relay'?'每次画图':'每题时间'
  $('gHintControl').hidden=mode!=='classic'
  $('gFilters').hidden=comic()
  for(const item of $('gFilters').children)item.setAttribute('aria-pressed',String(range===item.dataset.range))
  const pack=packs().find(d=>d.theme===topic.value)
  const count=custom()?guessList.custom(rows,range).length:range==='short'?pack.short:range==='long'?pack.count-pack.short:pack.count
  const invalid=count<required()
  $('gAvailable').textContent=invalid?'题目不足，至少 '+required()+' 题':count+' 题可用'+(mode==='relay'?' · 猜词 30 秒':'')
  $('gAvailable').classList.toggle('gError',invalid)
  b.disabled||=invalid
  b.textContent=empty?'开桌邀请画友':players.length<2?'等一位画友加入':mode==='relay'?'开始接龙 · '+players.length+' 人同时画':'开始游戏 · 共 '+players.length*+loops.value+' 题'
 }
 function showCards(){
  const query=$('gFind').value.trim().toLowerCase()
  const cards=packs().filter(d=>(activeTab==='全部'||d.group===activeTab)&&d.theme.toLowerCase().includes(query))
  $('gCards').replaceChildren(...cards.map(d=>{
   const b=button('',()=>{topic.value=d.theme;range='all';book.close();update()})
   b.setAttribute('aria-pressed',String(d.theme===topic.value))
   const n=el('b','',''),info=el('small','','')
   n.textContent=d.theme
   info.textContent=d.count+' 题 · '+(d.comic?'漫画标题':d.short===0?'4 字以上':d.short===d.count?'1～3 字':d.short+' 个短词')
   b.append(n,info);return b
  }))
  if(!cards.length)$('gCards').append(el('p','','没有匹配的题库，试试其他名称。'))
 }
 function select(tab){
  activeTab=tab
  for(const b of $('gTabs').children)b.setAttribute('aria-pressed',String(b.textContent===tab))
  $('gBuiltins').hidden=tab==='自定义'
  $('gCustom').hidden=tab!=='自定义'
  if(tab==='自定义')inspect()
  else showCards()
 }
 function open(tab){
  const groups=new Set(packs().map(d=>d.group))
  const tabs=groups.size>1?['全部',...groups]:[...groups]
  $('gTabs').replaceChildren(...[...tabs,'自定义'].map(name=>button(name,()=>select(name))))
  $('gFind').value=''
  select(tab||(groups.size>1?'全部':[...groups][0]))
  $('gBookTitle').textContent=comic()?'漫画标题库':'猜词题库'
  book.showModal()
 }
 $('gBrowse').onclick=()=>open(custom()?'自定义':null)
 $('gBookClose').onclick=()=>book.close()
 $('gFind').oninput=showCards
 const draftBox=$('gDraft'),selector=$('gImportTheme'),file=$('gFile')
 function inspect(){
  const raw=draftBox.value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  draft=guessList.custom(raw).map(w=>[w.word,...w.aliases])
  const ignored=raw.length-draft.length
  $('gDraftStatus').textContent=raw.length>5000?'一次最多导入 5,000 题':draft.length+' 题可用'+(ignored?' · 略过 '+ignored+' 条重复或无效题':'')+(draft.length<required()?' · 至少 '+required()+' 题':'')
  $('gApply').disabled=draft.length<required()
 }
 selector.onchange=()=>{
  const {rows}=lists[+selector.value]
  draftBox.value=rows.map(s=>Array.isArray(s)?(typeof s[0]==='string'?s[0].replaceAll('/','／'):''):typeof s==='string'?s:'').join('\n')
  draftBox.scrollTop=0;inspect()
 }
 draftBox.oninput=inspect
 $('gFileButton').onclick=()=>file.click()
 file.onchange=async()=>{
  const f=file.files[0]
  file.value=''
  if(!f)return
  try{
   if(f.size>4*1024*1024)throw Error('文件超过 4 MiB，请拆成较小的题单。')
   const items=guessList.parse(await f.text(),f.name)
   if(!items.length)throw Error('找不到题单，请使用带 Words 的 JSON 或逐行 TXT。')
   lists=items
   selector.replaceChildren(...items.map((item,i)=>new Option((item.name||'题单').slice(0,58)+' · '+item.rows.length+' 题',i)))
   selector.hidden=items.length<2
   selector.onchange()
  }catch(err){
   $('gDraftStatus').textContent=err instanceof SyntaxError?'JSON 格式有误，请检查文件。':err.message
   $('gApply').disabled=true
  }
 }
 $('gApply').onclick=()=>{
  if(draft.length<required())return
  rows=draft;fill('自定义');range='all';book.close();update()
 }
 function hide(){
  if(book.open)book.close()
 }
 function reset(){
  hide();initialized=false;rows=[];draft=[];lists=[];draftBox.value=''
  selector.replaceChildren();selector.hidden=true;file.value=''
 }
 return {hide,reset,render(s,bad){
  state=s;offline=bad
  if(local&&!initialized){
   mode=s.mode;range=s.range;time.value=s.duration;loops.value=s.loops;hints.checked=s.hints
   fill(s.topic);initialized=true
  }
  draw()
 }}
}

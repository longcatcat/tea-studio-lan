'use strict'
const {randomInt}=require('node:crypto')
const {catalog,resolve,sampler}=require('./guess-decks.cjs')
const {key,letters}=require('./guess-list.js')
const board=require('./guess-board.cjs')
const createRelay=require('./room-relay.cjs')
const PICK=12000,REVEAL=6000
const online=(p,now)=>p?.active&&!p.reset&&!p.blocked&&now-p.time<15000
const initial={mode:'classic',topic:'综合题库',range:'all',duration:60,loops:1,hints:true}
function settings(m){
 const {mode='classic',topic,range='all',duration,loops,hints=true}=m
 if(!['classic','comic','relay'].includes(mode)||!['all','short','long'].includes(range)||
    ![30,45,60,90,120,180].includes(duration)||![1,2,3].includes(loops)||typeof hints!=='boolean')return
 if(topic!=='自定义'&&!catalog.some(d=>d.theme===topic&&d.comic===(mode==='comic')))return
 return {mode,topic,range,duration,loops,hints}
}
// One temporary table per room. Never put prompts, custom lists, or drawings
// in the shared room object, chat, or persistent layer history.
module.exports=function createGame({lookup,now=Date.now,random=randomInt}){
 let rev=0,stage=0,serial=0,phase='idle',deadline=0,limit=0,pausedAt=null,options={...initial}
 const newPaper=()=>board(()=>++serial)
 let blank=newPaper(),paper=blank,album=[],deck,relay
 let roster=[],order=[],turn=0,drawer=null,choices=[],solution=null,swapped=false
 let reason='',hint='',log=[],ballot=[],voting=false
 const playing=()=>['pick','paint','caption','reveal'].includes(phase)
 const comic=()=>options.mode==='comic'
 const find=id=>roster.find(a=>a.id===id&&!a.left)
 const players=()=>roster.filter(a=>!a.left)
 const remaining=()=>Math.max(0,deadline-(pausedAt??now()))
 const canJoin=p=>online(p,now())&&!p.restricted
 const changed=()=>rev++
 function set(next,ms=0){
  phase=next;limit=ms;deadline=ms?(pausedAt??now())+ms:0;stage++;changed()
 }
 function reset(){
  roster=[];order=[];drawer=null;turn=0;deck=relay=null
  choices=[];solution=null;reason=hint='';log=[];pausedAt=null
  album=[];ballot=[];swapped=voting=false;blank=paper=newPaper()
 }
 function open(host,replay){
  const group=replay?players().map(a=>lookup(a.id)).filter(canJoin):[host]
  reset()
  for(const p of group)join(p)
  set('lobby')
 }
 function join(p){
  if(find(p.id))return
  roster.push({id:p.id,name:p.nick,score:0,solved:false,left:false,last:-Infinity,gain:0,ready:false})
  changed()
 }
 function archive(why){
  if(!solution||album.at(-1)?.paper===paper)return
  paper.seal()
  album.push({paper,word:solution.word,author:roster.find(a=>a.id===drawer)?.name,reason:why,
   hits:roster.filter(a=>a.solved).map(a=>a.name),round:turn})
 }
 function finish(why){
  if(relay)album=relay.archive()
  else archive(why)
  choices=[];reason=why;pausedAt=null;set('end')
 }
 function next(){
  while(++turn<=order.length&&!find(order[turn-1])){}
  if(turn>order.length){turn=order.length;return finish('全部轮次完成')}
  drawer=order[turn-1];solution=null;log=[];hint=reason=''
  for(const a of roster){a.solved=a.ready=false;a.gain=0;a.last=-Infinity;delete a.vote}
  paper=newPaper();swapped=voting=false;ballot=[]
  choices=deck.take(3)
  set('pick',options.topic==='二次元动漫'||comic()?20000:PICK)
 }
 function pick(index){
  solution=choices[index];deck.use(solution);choices=[]
  if(comic()){
   ballot=deck.take(3,[solution],false)
   ballot.splice(random(4),0,solution)
  }
  set('paint',options.duration*1000)
 }
 function reveal(why){
  if(!solution&&choices.length){solution=choices[0];deck.use(solution)}
  choices=[];reason=why;archive(why);set('reveal',comic()?10000:REVEAL)
 }
 function everyone(){
  return players().every(a=>a.id===drawer||a.ready)
 }
 function leave(id){
  const a=find(id)
  if(!a)return
  if(phase==='lobby'){
   roster=roster.filter(p=>p!==a)
   if(options.mode==='relay'&&roster.length<=2)options.loops=1
  }else a.left=true
  changed()
  if(!playing())return
  if(players().length<2)return finish('在线玩家不足两人')
  if(relay)return relay.check()
  if(phase==='reveal')return
  if(id===drawer)reveal('画手已离开')
  else if(phase==='paint'&&everyone())reveal(comic()?'大家都选好了':'大家都猜中了')
 }
 function tick(room){
  const t=now()
  if(phase==='idle'||phase==='end'){
   pausedAt=room.paused?(pausedAt??t):null
   return
  }
  for(const a of players()){
   const p=lookup(a.id)
   if(online(p,t))a.offline=null
   else a.offline??=t
   if(a.offline!=null&&t-a.offline>=5000||p?.restricted||p?.blocked){
    if(a.id===room.owner){reset();set('idle');return}
    leave(a.id)
   }
  }
  if(phase==='end')return
  if(room.paused&&pausedAt==null){pausedAt=t;changed()}
  if(!room.paused&&pausedAt!=null){
   if(deadline)deadline+=t-pausedAt
   pausedAt=null;changed()
  }
  if(pausedAt!=null||!playing())return
  if(t>=deadline){
   if(relay)relay.next()
   else if(phase==='pick')pick(0)
   else if(phase==='paint')reveal('时间到')
   else next()
  }else if(!relay&&phase==='paint'){
   if(comic()){
    if(!voting&&limit-remaining()>=Math.min(15000,limit/3)){voting=true;changed()}
   }else if(options.hints&&remaining()<=limit/3){
    const chars=letters(solution.word)
    if(chars.length>=3){
     const n=remaining()<=limit/6&&chars.length>=5?2:1
     const next=chars.slice(0,n).join('')+' ·'.repeat(Math.min(12,chars.length-n))
     if(next!==hint){hint=next;changed()}
    }
   }
  }
 }
 function submit(a,m){
  if(a.ready)return '已经提交，等其他画友试试吧'
  let correct=false
  if(comic()){
   if(!voting||m.op!=='vote'||!Number.isInteger(m.index)||!ballot[m.index])return '请在开猜后选择一个标题'
   a.vote=m.index;a.ready=true
   correct=ballot[m.index]===solution
   if(!correct)log.push({id:a.id,choice:ballot[m.index].word})
  }else{
   if(m.op!=='guess'||typeof m.text!=='string'||m.text.length>64)return '答案请控制在 64 个字以内'
   const guess=key(m.text)
   if(!guess)return '请写下你的答案'
   if(now()-a.last<450)return '稍等一下再猜'
   a.last=now()
   const matches=[solution.word,...solution.aliases].map(key)
   correct=matches.includes(guess)
   if(!correct&&matches.some(word=>guess.includes(word)))return '请只输入一个词，去掉多余的字再猜'
   if(!correct)log.push({id:a.id,text:m.text.trim()})
  }
  if(correct){
   const pts=10+Math.round(10*remaining()/limit)
   a.ready=a.solved=true;a.score+=pts;a.gain+=pts
   const artist=find(drawer)
   artist.score+=5;artist.gain+=5
   log.push({id:a.id,points:pts,...comic()?{choice:solution.word}:{}})
  }
  if(log.length>36)log.shift()
  if(everyone())reveal(comic()?'大家都选好了':'大家都猜中了')
  changed()
 }
 function action(p,m,room){
  const host=room.owner===p.id,person=lookup(p.id)
  if(m.stage!==stage)return '题目已更新'
  if(m.op==='close'&&host){reset();options={...initial};set('idle');return}
  if(m.op==='stop'&&host&&playing()){finish('房主提前结束了本局');return}
  if(m.op==='leave'&&!host){leave(p.id);return}
  if(room.paused||!canJoin(person))return '当前只能观战，需有绘画权限才能参加'
  if(m.op==='open'&&host&&(phase==='idle'||phase==='end')){
   open(person,phase==='end')
   options=settings(m)||options
   return
  }
  if(phase==='lobby'){
   if(m.op==='join'){join(person);return}
   if(host&&['setup','start'].includes(m.op)){
    const opts=settings(m)
    if(!opts)return '请选择有效的游戏设置'
    if(m.op==='setup'){options=opts;changed();return}
    if(roster.length<2||roster.some(a=>!canJoin(lookup(a.id))))return '需要至少两名在线玩家，请等画友加入'
    if(opts.mode==='relay'&&roster.length===2&&opts.loops>1)return '双人接龙每人画一次，三人起可多轮接力'
    const words=resolve({...opts,rows:m.rows})
    const min=opts.mode==='comic'?4:3
    if(!words||words.length<min)return '可用题目不足，需要至少 '+min+' 道不同的题'
    options=opts;deck=sampler(words,random)
    if(opts.mode==='relay'){
     relay=createRelay({players,set,finish,changed,newPaper,deck,...opts})
     return relay.start()
    }
    for(let i=0;i<opts.loops;i++)order.push(...roster.map(a=>a.id))
    next();return
   }
  }
  const a=find(p.id),artist=p.id===drawer
  if(!a||!playing())return '你正在观战'
  if(relay)return relay.action(a,m)
  if(phase==='pick'&&artist){
   if(m.op==='pick'&&Number.isInteger(m.index)&&choices[m.index])return pick(m.index)
   if(m.op==='swap'&&!swapped&&deck.reroll){
    choices=deck.take(3,choices);swapped=true;set('pick',limit);return
   }
  }
  if(phase==='reveal'&&host&&m.op==='next')return next()
  if(phase==='paint'){
   if(m.op==='skip'&&(artist||host))return reveal('本题跳过')
   if(comic()&&m.op==='publish'&&artist&&!voting){
    if(!paper.hasInk())return '先画几笔再开猜吧'
    voting=true;changed();return
   }
   if(['guess','vote'].includes(m.op)&&!artist)return submit(a,m)
   if(artist&&['ink','undo','redo','clear'].includes(m.op))return paper.draw(m)
  }
  return '现在不能进行这项操作'
 }
 function view(p,seen={}){
  const canPlay=canJoin(lookup(p.id)),paused=pausedAt!=null,artist=p.id===drawer
  const result={},a=find(p.id),end=phase==='end',waiting=phase==='idle'||phase==='lobby'
  const page=end&&album.length?(Number.isInteger(seen.want)&&album[seen.want]?seen.want:relay?0:album.length-1):undefined
  const state={}
  let surface=paper
  if(end&&album[page])surface=album[page].paper
  else if(relay&&!end)surface=relay.view(a,state)||blank
  if(seen.rev!==rev||seen.canPlay!==canPlay||seen.paused!==paused||seen.page!==page){
   // Do not reveal which comic titles scored until the last ballot is locked.
   const secret=comic()&&phase==='paint'
   Object.assign(state,{phase,rev,stage,canPlay,paused,...options,limit,
    turn:state.turn??turn,total:state.total??order.length,drawer,reason,left:remaining(),hint,log:secret?[]:log,
    players:roster.map(({id,name,score,solved,left,gain,ready})=>({id,name,left,ready,
     score:secret?score-gain:score,solved:secret?false:solved,gain:secret?0:gain}))})
   if(waiting)state.catalog=catalog
   if(end){
    state.page=page;state.album=album.map(({paper,...info})=>info)
   }
   if(!relay){
    if(phase==='pick'&&artist){
     state.choices=choices.map(w=>[w.word,w.theme]);state.canSwap=deck.reroll&&!swapped
    }
    if(solution){
     state.theme=solution.theme
     if(!comic())state.length=letters(solution.word).length
     if(artist||phase==='reveal'||end)state.answer=solution.word
     if(secret){
      state.unlock=Math.max(0,Math.min(15000,limit/3)-(limit-remaining()))
      state.voting=voting
      if(a&&voting&&!artist){state.ballot=ballot.map(w=>w.word);state.vote=a.vote}
     }
    }
   }
   result.state=state
  }
  const update=surface.delta(seen)
  if(update)result.paper=update
  return result
 }
 // Only the finished chain requested by this room member, never a live hand.
 function story(request){
  if(phase!=='end'||!relay||request.stage!==stage)throw Error('接龙已更新，请在本局回顾中保存')
  const pages=album.filter(page=>page.chain===request.chain)
  if(!pages.length)throw Error('没有找到这条接龙')
  return {pages:pages.map(({paper,...page})=>({...page,parts:paper.delta({}).parts}))}
 }
 return {tick,action,view,story}
}

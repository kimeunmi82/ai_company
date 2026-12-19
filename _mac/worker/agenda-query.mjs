import {spawnSync} from 'node:child_process'
const DAY=86400000
const iso=t=>new Date(t+32400000).toISOString()
const day=t=>iso(t).slice(0,10)
const ms=d=>Date.parse(d+'T00:00:00+09:00')
const shift=(d,n)=>day(ms(d)+n*DAY)
const compact=s=>s.toLowerCase().replace(/\s/g,'')
const names={업무:'Google 업무',개인:'Mac 개인'}
export function plan(message,now=Date.now()){
 const s=compact(message),today=day(now)
 if(!/일정|스케[줄쥴]|캘린더|달력|인스타툰소재|정가이소재/.test(s))return
 if(/등록|추가|수정|삭제|변경|취소|옮겨|잡아|넣어/.test(s)&&!/소재/.test(s))return
 const dates=[]
 if(/일정표.*(?:만들|작성)|일정관리.*(?:방법|설명)/.test(s))return
 for(const m of s.matchAll(/(?:(\d{4})[년./-])?(\d{1,2})[월./-](\d{1,2})일?/g)){
  const d=(m[1]||today.slice(0,4))+'-'+m[2].padStart(2,'0')+'-'+m[3].padStart(2,'0')
  if(!Number.isFinite(ms(d))||day(ms(d))!==d)return {error:'날짜를 확인해 주세요.'}
  dates.push(d)
 }
 let days=[...new Set(dates)].sort()
 const range=(start,n)=>Array.from({length:n},(_,i)=>shift(start,i))
 if(days.length===2&&/부터|~|에서.*까지/.test(s)){
  const n=(ms(days[1])-ms(days[0]))/DAY+1
  if(n>62)return {error:'한 번에 62일 이내로 요청해 주세요.'}
  days=range(days[0],n)
 }
 if(!days.length){
  const week=/(지난|이번|다음)주|주간/.exec(s),month=/(지난|이번|다음)(달|개월)|(\d{1,2})월|월간/.exec(s)
  if(week)days=range(shift(today,({지난:-7,다음:7}[week[1]]||0)-(new Date(today).getUTCDay()+6)%7),7)
  else if(month){
   if(month[3]&&(+month[3]<1||+month[3]>12))return {error:'월을 확인해 주세요.'}
   const m=month[3]?+month[3]-1:+today.slice(5,7)-1+({지난:-1,다음:1}[month[1]]||0)
   const y=+today.slice(0,4)
   days=range(day(Date.UTC(y,m,1)),new Date(Date.UTC(y,m+1,0)).getUTCDate())
  }else{
   for(const [key,n] of Object.entries({어제:-1,오늘:0,내일:1,모레:2}))if(s.includes(key))days.push(shift(today,n))
  }
 }
 const toon=/인스타툰|정가이/.test(s)
 const draft=toon&&/제작|만들|작성|그려|게시|올려|발행|기획/.test(s)
 const keyword=message.match(/["“‘']([^"”’']{1,60})["”’']/)?.[1]||message.match(/(?:검색어|키워드)\s*[:=]\s*(\S+)/)?.[1]||s.match(/교회|가족|회의|면접|예배|병원/)?.[0]
 if(!days.length){
  if(toon||keyword)days=range(today,31)
  else if(/^(?:알렉스|alex)?(?:업무|개인)?일정(?:알려줘|조회|확인해줘)?$/.test(s))days=[today]
  else return
 }
 if(ms(days.at(-1))-ms(days[0])>=62*DAY)return {error:'조회 날짜 간격을 62일 이내로 나누어 주세요.'}
 const context=s.replace(/^업무지시·[^·]+?(?=오늘|내일|이번|캘린더|\d)/,'')
 const personal=/개인|가족|교회|맥캘린더|mac캘린더/.test(context),business=/업무|구글|google/.test(context)||toon
 return {days,kinds:personal===business?['업무','개인']:personal?['개인']:['업무'],toon,draft,keyword}
}
export function readRange(days){
 const p=spawnSync('.local/agenda-reader',['--range',days[0],shift(days.at(-1),1)],{encoding:'utf8',timeout:8000,maxBuffer:4000000})
 if(p.status!==0)return {error:p.status===3?'터미널의 캘린더 전체 접근 권한을 확인해 주세요.':'Calendar-Sync.command를 실행해 연결을 확인해 주세요.'}
 try{return JSON.parse(p.stdout)}catch{return {error:'캘린더 응답을 읽지 못했습니다.'}}
}
export function collect(p,source=readRange){
 const data=source(p.days),items=[],missing=[]
 for(const k of p.kinds){
  if(!Array.isArray(data[k])){missing.push(names[k]);continue}
  for(const e of data[k]){
   const title=compact(e.title)
   if(p.toon&&!/정가이|인스타툰/.test(title))continue
   if(p.keyword&&!title.includes(compact(p.keyword)))continue
   for(const d of p.days){
    const start=ms(d)
    if(e.start>=start+DAY||Math.max(e.end,e.start+1)<=start)continue
    items.push({day:d,time:e.allDay?'':iso(Math.max(start,e.start)).slice(11,16),title:e.title,mac:k==='개인'})
   }
  }
 }
 items.sort((a,b)=>(a.day+a.time).localeCompare(b.day+b.time))
 return {items,missing,error:data.error}
}
export function lookup(message,now,source){
 const p=plan(message,now)
 if(!p)return
 if(p.error)return {state:'보류',text:p.error}
 const {items,missing,error}=collect(p,source)
 const span=p.days.length<=3?p.days.join(', '):p.days[0]+' ~ '+p.days.at(-1)
 const lines=['대표님, '+span+' 일정 조회 결과입니다.']
 if(missing.length)lines.push(missing.join(' · ')+' 미연결 · '+(error||'Calendar-Sync.command에서 캘린더 설정을 확인해 주세요.'))
 if(p.draft&&items.length){
  if(items.length>5)return {state:'보류',text:'소재가 여러 건입니다. 날짜나 검색어를 좁혀 주세요.'}
  return {draft:items.map(({day,title})=>({day,title:title.slice(0,300)}))}
 }
 if(missing.length<p.kinds.length){
  lines.push(p.kinds.map(k=>names[k]).filter(k=>!missing.includes(k)).join(' · ')+' 조회 '+items.length+'건')
  for(const e of items)lines.push(e.day+' '+(e.time||'종일')+' '+(e.mac?'개인':'업무')+' · '+e.title)
 }
 if(p.draft)lines.push('소재를 확인하지 못해 제작과 게시를 보류했습니다.')
 const text=lines.join('\n')
 return {state:p.draft||missing.length===p.kinds.length?'보류':'완료',text:text.length>1450?text.slice(0,1400)+'…\n날짜나 검색어를 좁혀 주세요.':text}
}

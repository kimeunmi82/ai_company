async function sendInNewChat(prompt,job){
 const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms))
 const normalize=s=>s.replace(/\r\n?/g,'\n').replace(/\u00a0/g,' ').replace(/\n+/g,'\n').trim()
 const wanted=normalize(prompt)
 const editor=()=>document.querySelector('.ProseMirror[contenteditable=true],#prompt-textarea[contenteditable=true]')
 const safe=()=>location.origin==='https://chatgpt.com'&&location.pathname==='/'&&!document.querySelector('[data-message-author-role], [role=dialog], [aria-modal=true]')
 const same=e=>normalize(e.innerText)===wanted
 async function watch(){
  let previous='',stable=0,conversation=''
  for(let n=0;n<3600;n++){
   await sleep(1000)
   if(location.origin!=='https://chatgpt.com')return
   if(location.pathname!=='/'){
    if(!/^\/(?:uc|c)\/[\w-]+$/.test(location.pathname))return
    if(conversation&&location.pathname!==conversation)return
    conversation=location.pathname
   }
   const turns=[...document.querySelectorAll('[data-message-author-role="user"],[data-message-author-role="assistant"]')]
   const first=turns.findIndex(el=>el.dataset.messageAuthorRole==='user')
   if(first<0)continue
   if(!same(turns[first]))return
   const answers=[]
   let next=false
   for(const el of turns.slice(first+1)){
    if(el.dataset.messageAuthorRole==='user'){next=true;break}
    if(el.innerText.trim())answers.push(el)
   }
   const last=answers.at(-1)
   if(!last)continue
   const body=answers.map(e=>e.innerText.trim()).join('\n\n')
   if(body!==previous){previous=body;stable=0;continue}
   const stop=document.querySelector('[data-testid="stop-button"],button[aria-label*="중지"],button[aria-label*="Stop generating"],.result-streaming')
   if(stop&&!next){stable=0;continue}
   const turn=last.closest('article,[data-testid^="conversation-turn"],[data-turn]')
   const finished=turn?.querySelector('[data-testid="copy-turn-action-button"],button[aria-label="복사"],button[aria-label="Copy"],button[aria-label="응답 복사"]')
   if(!next&&!finished)continue
   if(++stable<3)continue
   await chrome.runtime.sendMessage({type:'alex-answer',id:job,body})
   return
  }
 }
 let field
 for(let i=0;i<80;i++){
  field=editor()
  if(safe()&&field?.getBoundingClientRect().width&&document.readyState==='complete')break
  await sleep(200)
 }
 if(!safe()||!field)return '전송 보류 · 새 창의 로그인이나 안내창을 확인하세요.'
 // ChatGPT may restore this exact pending request when opening a new chat.
 await sleep(500)
 field=editor()
 if(!safe()||!field?.getBoundingClientRect().width)return '전송 보류 · 새 창을 확인하세요.'
 if(normalize(field.innerText)){
  if(!same(field))return '전송 보류 · 다른 초안이 있습니다. 새 창에서 초안을 보관하거나 비운 다음 다시 실행하세요.'
 }else{
  field.focus()
  if(!safe()||editor()!==field||normalize(field.innerText))return '전송 보류 · 입력란이 변경됐습니다.'
  if(!document.execCommand('insertText',false,prompt))return '입력 실패 · 새 창을 확인하세요.'
 }
 let stable=0
 for(let i=0;i<60;i++){
  await sleep(150)
  if(!safe())return '자동 전송 중지 · 새 창을 확인하세요.'
  const current=editor()
  if(!current||!current.getBoundingClientRect().width){stable=0;continue}
  if(!same(current))return '자동 전송 중지 · 입력 내용이 달라졌습니다. 새 창을 확인하세요.'
  if(field!==current){field=current;stable=0}
  if(++stable<3)continue
  const send=document.querySelector('button[data-testid="send-button"],button[aria-label="보내기"],button[aria-label="메시지 보내기"],button[aria-label="Send"],button[aria-label="Send prompt"]')
  if(!send||send.disabled||send.getAttribute('aria-disabled')==='true'||!send.getBoundingClientRect().width)continue
  send.click()
  if(job)void watch().catch(()=>{})
  for(let j=0;j<48;j++){
   await sleep(250)
   if([...document.querySelectorAll('[data-message-author-role="user"]')].some(el=>normalize(el.innerText).includes(wanted)))return 'ChatGPT 대화에 요청이 표시됐습니다. 결과는 새 창에서 확인하세요.'
  }
  return '보내기를 한 번 눌렀습니다. 중복 실행을 피하려면 새 창에서 전송 여부를 확인하세요.'
 }
 return '전송 보류 · 보내기 버튼을 찾지 못했습니다. 새 창을 확인하세요.'
}
let flushing=false
async function forwardPending(){
 if(flushing)return
 flushing=true
 try{
  const entries=Object.entries(await chrome.storage.local.get(null)).filter(([k])=>k.startsWith('pc-'))
  for(const [id,body] of entries){
   const res=await fetch('http://127.0.0.1:4180/pc-reply',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id,body}),redirect:'error',credentials:'omit',signal:AbortSignal.timeout(8000)})
   if(res.status===202||res.status===200)await chrome.storage.local.remove(id)
  }
 }catch{}finally{flushing=false}
}
async function acceptAnswer(msg,sender){
 if(sender.id!==chrome.runtime.id||sender.frameId!==0||!sender.tab||!sender.url?.startsWith('https://chatgpt.com/')||typeof msg.body!=='string'||!msg.body.trim()||!/^pc-[a-f0-9-]{36}$/.test(msg.id))return false
 const ticket=(await chrome.storage.session.get(msg.id))[msg.id]
 if(!ticket||ticket.tabId!==sender.tab.id||Date.now()>ticket.until)return false
 await chrome.storage.local.set({[msg.id]:msg.body})
 await chrome.storage.session.remove(msg.id)
 await forwardPending()
 return true
}
if(chrome.alarms){
 chrome.storage.local.setAccessLevel({accessLevel:'TRUSTED_CONTEXTS'})
 chrome.alarms.create('alex-delivery',{periodInMinutes:1})
 chrome.alarms.onAlarm.addListener(a=>{if(a.name==='alex-delivery')forwardPending()})
 chrome.runtime.onStartup.addListener(forwardPending)
}
async function launch(prompt){
 const win=await chrome.windows.create({url:'https://chatgpt.com/',type:'popup',focused:true,width:980,height:820})
 const tabId=win.tabs[0].id,job='pc-'+crypto.randomUUID()
 await chrome.storage.session.set({[job]:{tabId,until:Date.now()+3700000}})
 for(let i=0;i<100;i++){
  await new Promise(r=>setTimeout(r,150))
  const tab=await chrome.tabs.get(tabId)
  if(tab.status!=='complete'||!tab.url?.startsWith('https://chatgpt.com/'))continue
  const [r]=await chrome.scripting.executeScript({target:{tabId},func:sendInNewChat,args:[prompt,job]})
  return r.result
 }
 return '연결 시간 초과 · 새 창을 확인하세요.'
}
chrome.runtime.onMessage.addListener((msg,sender,reply)=>{
 if(msg?.type==='alex-answer'){acceptAnswer(msg,sender).then(reply).catch(()=>reply(false));return true}
 if(sender.id!==chrome.runtime.id||sender.frameId!==0||!sender.tab||!sender.url)return
 const url=new URL(sender.url)
 if(!['http://127.0.0.1:4180/','https://kimeunmi82.github.io/ai_company/','https://kimeunmi82.github.io/ai_company/index.html'].includes(url.origin+url.pathname)||typeof msg.prompt!=='string'||msg.prompt.length>5000)return
 launch(msg.prompt).then(message=>reply({message})).catch(()=>reply({message:'전송 여부를 확인할 수 없습니다. 새 창과 확장 권한을 확인하세요.'}))
 return true
})

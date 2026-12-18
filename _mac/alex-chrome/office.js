if(['http://127.0.0.1:4180/','https://kimeunmi82.github.io/ai_company/','https://kimeunmi82.github.io/ai_company/index.html'].includes(location.origin+location.pathname) && window===top){
 const form=document.querySelector('#compose')
 if(form){
  const button=form.querySelector('[type=submit]'), out=form.querySelector('output')
  form.querySelector('p').textContent='Alex 연결됨 · v1.2.0 · 이 창에서 요청한 답변은 텔레그램 개인 대화로 전달됩니다. 응답이 끝날 때까지 새 창을 열어 두세요.'
  let busy=false,armed=false
  button.addEventListener('click',e=>{
   if(!e.isTrusted||busy)return
   armed=true
   setTimeout(()=>armed=false,0)
  },true)
  form.addEventListener('submit',e=>{
   if(e.isTrusted&&armed&&e.submitter===button&&document.hasFocus()&&!busy){
    const field=form.querySelector('textarea')
    if(!field.value.trim())return
    armed=false
    form.addEventListener('alex-run',ev=>{
     if(ev.defaultPrevented)return
     const prompt=ev.detail
     if(typeof prompt!=='string'||!prompt.endsWith('\n'+field.value.trim()))return
     ev.preventDefault()
     ev.stopImmediatePropagation()
     busy=button.disabled=true
     out.textContent='새 창에서 ChatGPT 연결 중…'
     chrome.runtime.sendMessage({prompt}).then(r=>{
      out.textContent=r?.message||'전송을 확인할 수 없습니다. 새 창을 확인하세요.'
     }).catch(()=>{out.textContent='연결이 끊겼습니다. 새 창을 확인한 후 페이지를 새로고침하세요.'})
      .finally(()=>{busy=button.disabled=false})
    },{once:true})
   }
  },true)
 }
}

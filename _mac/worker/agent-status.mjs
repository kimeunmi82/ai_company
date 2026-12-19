const origin='http://127.0.0.1:4180'
async function check(url,options,report){
 try{
  const response=await fetch(url,{...options,signal:AbortSignal.timeout(10000)})
  console.log(report(await response.json()))
 }catch{console.log('연결 상태를 확인하지 못했습니다. 잠시 후 재확인하세요.')}
}
await check(origin+'/tg',{},d=>d.online?'텔레그램 · 연결됨':'텔레그램 · 수신 미확인, 네트워크와 키체인 및 봇 토큰을 확인하세요.')
await check('http://127.0.0.1:4181/alex',{headers:{Origin:origin}},d=>d.ready?'Codex · 연결됨':'Codex · 응답 확인 중')
await check(origin+'/agenda',{method:'POST',headers:{Origin:origin,'X-Office':'1','X-Day':'0'}},d=>d.error?'캘린더 · 시스템 설정의 개인정보 보호 및 보안 → 캘린더에서 Alex 접근을 확인하세요.':d.missing?.length?'캘린더 미연결 · '+d.missing.join(', '):'개인 및 업무 캘린더 · 조회 가능')

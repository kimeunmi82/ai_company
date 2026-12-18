import assert from 'node:assert/strict'
import {openOffice} from './sqlite.mjs'
import {live} from './live.mjs'
const db=openOffice(':memory:'),api=live(db)
for(const n of [1,2])db.prepare("INSERT INTO alex_requests VALUES(?,'local',?,'업무 지시','Alex','테스트',0)").bind(n,String(n)).run()
api.enqueue(2);api.enqueue(2)
assert.deepEqual(api.check().map(x=>x.number),[2])
api.update(2,'시작')
assert.throws(()=>api.update(2,'시작'))
assert.deepEqual(api.check(),[])
api.update(2,'진행 중')
api.update(2,'완료','수신 확인')
assert.throws(()=>api.update(2,'진행 중'))
assert.equal(api.status().items[0].result,'수신 확인')
assert.deepEqual(api.check(),[])
console.log('live OK')

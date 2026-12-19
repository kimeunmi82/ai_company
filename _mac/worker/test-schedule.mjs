import assert from 'node:assert/strict'
import {readFileSync,existsSync} from 'node:fs'
import {collect} from './agenda-query.mjs'
const html=readFileSync(existsSync('pages/index.html')?'pages/index.html':'../index.html','utf8')
const js=html.slice(html.indexOf('function dailyBoard()'),html.indexOf('function floorView()'))
const ui=new Map()
function get(k){
 if(!ui.has(k))ui.set(k,{children:[],setAttribute(k,v){this[k]=v},replaceChildren(){this.children=[]}})
 return ui.get(k)
}
function add(node,tag,textContent){const el={textContent,children:[]};node.children.push(el);return el}
const doc={querySelector:()=>true,querySelectorAll:()=>[],addEventListener(){}}
const days=['2026-12-17','2026-12-18','2026-12-19','2026-12-20','2026-12-21']
class Clock extends Date{static now(){return Date.parse('2026-12-19T08:00:00+09:00')}}
const event=(start,end,title,allDay=false)=>({start:Date.parse(start+'+09:00'),end:Date.parse(end+'+09:00'),title,allDay})
const personal=[event('2026-12-21T10:00','2026-12-21T11:00','개인'),event('2026-12-21T07:30','2026-12-21T08:00','가족')]
const work=[event('2026-12-21T09:00','2026-12-21T09:30','업무'),event('2026-12-21T00:00','2026-12-22T00:00','종일',true)]
const mock=async(url,opts)=>{
 const day=days[Number(opts.headers['x-day'])+2]
 const input=day===days[3]?{업무:work}:{개인:personal,업무:work}
 return {ok:true,json:()=>({day,...collect({days:[day],kinds:['개인','업무']},()=>input)})}
}
const init=Function('document','window','location','base','extra','el','$','localStorage','setInterval','Date','fetch',js+';dailyBoard()')
init(doc,{addEventListener(){}},{protocol:'http:'},[],[],add,get,{getItem:()=>null},()=>{},Clock,mock)
const settle=()=>new Promise(resolve=>setImmediate(resolve))
await settle()
assert.match(get('#agendaSource').textContent,/업무 일정 0건.*개인 일정 0건/)
get('#tomorrowBtn').onclick()
await settle()
assert.match(get('#agendaSource').textContent,/업무 일정 0건.*개인 일정 미연결/)
get('#agendaDate').onchange({target:{value:days[4]}})
await settle()
assert.match(get('#agendaSource').textContent,/업무 일정 2건.*개인 일정 2건/)
assert.deepEqual(get('#agenda').children.map(r=>r.children[0].textContent),['종일','07:30','09:00','10:00'])
assert.equal(get('#tomorrowBtn')['aria-pressed'],'false')
get('#todayBtn').onclick();await settle()
assert.equal(get('#agendaDate').value,days[2])
console.log('Calendar source counts, empty, disconnected, selected date and sorted mixed events OK')

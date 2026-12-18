import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
export function openOffice(path){
 const db=new DatabaseSync(path)
 db.exec(readFileSync(new URL('../drizzle/0000_alex_requests.sql',import.meta.url),'utf8'))
 return {batch:arr=>arr.map(q=>q.run()),prepare(sql){
  const stmt=db.prepare(sql)
  let args=[]
  return {bind(...a){args=a;return this},run:()=>({meta:stmt.run(...args)}),all:()=>({results:stmt.all(...args)}),first:()=>stmt.get(...args)}
 }}
}

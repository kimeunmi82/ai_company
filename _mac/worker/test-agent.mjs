import {installFiles,validate} from './agent-setup.mjs'
import {mkdtempSync,rmSync,readFileSync,writeFileSync,mkdirSync,copyFileSync,symlinkSync,existsSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {execFileSync} from 'node:child_process'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const tmp=mkdtempSync(join(tmpdir(),'Alex & test-')),root=join(tmp,'AI OFFICE'),src=join(tmp,'src')
try{
 mkdirSync(join(src,'.local'),{recursive:true})
 for(const d of ['worker','drizzle','alex-chrome'])symlinkSync(join(process.cwd(),d),join(src,d))
 symlinkSync(existsSync('pages/index.html')?join(process.cwd(),'pages'):join(process.cwd(),'..'),join(src,'pages'))
 const db=new DatabaseSync(join(src,'.local/office.sqlite'))
 db.exec('CREATE TABLE tg_config(bot INTEGER, owner INTEGER); INSERT INTO tg_config VALUES(42,12)')
 db.close()
 writeFileSync(join(src,'.local/other-secret'),'test')
 await installFiles(src,root)
 assert(!existsSync(join(root,'.local/other-secret')))
 const data=new DatabaseSync(join(root,'.local/office.sqlite'))
 data.exec('UPDATE tg_config SET owner=13')
 await installFiles(src,root)
 assert.equal(data.prepare('SELECT owner FROM tg_config').get().owner,13)
 data.close()
 globalThis.fetch=async url=>{assert(url.startsWith('https://api.telegram.org/bot42:'));return {ok:true,json:async()=>({result:{id:42}})}}
 await validate(root,'42:'+'x'.repeat(30))
 await assert.rejects(validate(root,'45:'+'x'.repeat(30)))
 for(const name of ['web','telegram','codex']){
  const file=join(root,'agents/local.aioffice.'+name+'.plist')
  execFileSync('plutil',['-lint',file])
  const xml=readFileSync(file,'utf8')
  assert.match(xml,/KeepAlive<\/key><true/);assert.match(xml,/RunAtLoad<\/key><true/)
  assert(!xml.includes('42:'))
 }
 for(const command of ['Alex-Auto','Telegram-Alex','Calendar-Sync','Codex-Alex'])execFileSync('/bin/zsh',['-n',command+'.command'])
 const bundle=join(tmp,'Alex.app'),bin=join(bundle,'Contents/MacOS/Alex')
 mkdirSync(join(bundle,'Contents/MacOS'),{recursive:true})
 copyFileSync('worker/agent-info.plist',join(bundle,'Contents/Info.plist'))
 execFileSync('clang',['-fobjc-arc','-fblocks','-framework','Foundation','-framework','Security','-framework','EventKit','worker/agent.m','-o',bin])
 execFileSync('codesign',['--force','--sign','-',bundle])
 execFileSync('codesign',['--verify',bundle])
 execFileSync('sh',['worker/calendar-build.sh'],{cwd:root})
 execFileSync(process.execPath,['--input-type=module','-e',"await import('./worker/telegram.mjs');await import('./worker/codex-server.mjs')"],{cwd:root})
 console.log('Agent build, signature, launchd plists, bot validation, migration and restart data checks OK')
}finally{rmSync(tmp,{recursive:true,force:true})}

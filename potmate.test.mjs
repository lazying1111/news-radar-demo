import {potmate,potTick} from './worker/potmate.mjs'
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
import {createHmac} from 'node:crypto'
let db=new DatabaseSync(':memory:')
let e={POT_LINE_OWNER:'owner',POT_LINE_SECRET:'test',POT_LINE_TOKEN:'mock',QUOTA:{prepare(q){let s={get:(...a)=>db.prepare(q).get(...a),all:(...a)=>db.prepare(q).all(...a),run:(...a)=>db.prepare(q).run(...a)};return {a:[],bind(...a){this.a=a;return this},first(){return s.get(...this.a)},all(){return{results:s.all(...this.a)}},run(){return{meta:s.run(...this.a)}}}},batch:xs=>xs.map(x=>x.run())}}
let sent=[],token=''
global.fetch=async(url,x)=>{sent.push(JSON.parse(x.body));return Response.json({})}
async function chat(text,userId='owner',valid=true){
 let body=JSON.stringify({events:[{source:{userId,type:'user'},replyToken:'t',message:{type:'text',text}}]})
 return potmate(new Request('https://test/potmate/line',{method:'POST',body,headers:{'x-line-signature':valid?createHmac('sha256','test').update(body).digest('base64'):''}}),e)}
let api=(x)=>potmate(new Request('https://test/potmate/api',{method:'POST',headers:{origin:'https://potmate-riverfish-3p.vocalostrich64.chatgpt.site',authorization:'Bearer '+token},body:JSON.stringify(x)}),e)
assert.equal((await chat('配對','owner',false)).status,401)
await chat('配對','other');assert.equal(sent.length,0)
await chat('配對');let code=sent.pop().messages[0].text.split('\n')[1]
let r=await (await api({op:'pair',code})).json();assert.ok(r.token)
assert.equal((await api({op:'pair',code})).status,401);token=r.token
let task={op:'add',id:crypto.randomUUID(),label:'IG 鍋',due:Date.now()+30000}
assert.equal((await api(task)).status,200);assert.equal((await api(task)).status,409)
await chat('待辦');assert.match(sent.pop().messages[0].text,/IG 鍋/)
await chat('暫停');db.exec("update potmate_tasks set due="+(Date.now()-100));await potTick(e);assert.equal(sent.length,1)
await chat('恢復');await potTick(e);await potTick(e);assert.equal(sent.filter(x=>x.to).length,1)
await chat('解除');assert.equal((await api({op:'list'})).status,401);console.log('PASS')

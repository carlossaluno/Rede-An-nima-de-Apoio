const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('node:net');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { io } = require('socket.io-client');
const http = require('node:http');
function req(url,opts={}){return new Promise((resolve,reject)=>{const q=http.request(url,opts,r=>{let body='';r.setEncoding('utf8');r.on('data',x=>body+=x);r.on('end',()=>resolve({status:r.statusCode,json:async()=>JSON.parse(body)}));});q.on('error',reject);q.end(opts.body);});}
const { servidor } = require('./servidor');
const host='sae-teste.onrender.com', origem='https://'+host, token='T'.repeat(43);
const op=(s,e,d={})=>s.timeout(8000).emitWithAck(e,d);
async function portaLivre(){const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function ambiente(t){const porta=await portaLivre(), dir=await mkdtemp(join(tmpdir(),'sae-render-'));t.after(()=>rm(dir,{recursive:true,force:true}));await servidor(t,{RENDER:'true',RENDER_EXTERNAL_URL:origem,PORT:String(porta),ELO_IA_MODELO:'',ELO_PROF_DB:join(dir,'prof.sqlite'),ELO_REVISAO_TOKEN:token,ELO_CHAMADAS:'0'});return `http://127.0.0.1:${porta}`;}
async function cliente(t,url,ip){const s=io(url,{autoConnect:false,reconnection:false,forceNew:true,transports:['websocket'],extraHeaders:{Host:host,Origin:origem,'X-Forwarded-For':ip}});t.after(()=>s.disconnect());const pronto=once(s,'connect',{signal:AbortSignal.timeout(5000)});s.connect();await pronto;return s;}
const evento=(s,e)=>once(s,e,{signal:AbortSignal.timeout(5000)}).then(([d])=>d);
test('Render simulado: host público, health check, chat e revisão protegida',{timeout:25000},async t=>{
 const url=await ambiente(t);const headers={Host:host};
 assert.equal((await req(url,{headers})).status,200);
 assert.deepEqual(await (await req(url+'/saude',{headers})).json(),{ok:true});
 assert.equal((await req(url)).status,421);
 const a=await cliente(t,url,'192.0.2.1'),b=await cliente(t,url,'192.0.2.2');
 await op(a,'entrar',{papel:'estudante',aceitou:true});const p=evento(a,'pareado');const r=await op(b,'entrar',{papel:'ouvinte',aceitou:true});await p;
 const m=evento(b,'mensagem');assert.ok((await op(a,'mensagem',{sala:r.estado.sala,texto:'Olá, tudo bem?'})).ok);assert.equal((await m).texto,'Olá, tudo bem?');
 const c=await cliente(t,url,'192.0.2.3');
 const cred={crp:'00/12345',nome:'Profissional fictício',email:'demo@example.test',senha:'Exemplo-ficticio-123',consentiu:true};
 assert.ok((await op(c,'prof_cadastrar',cred)).ok);
 const revisar=(dados,auth=token,extra={})=>req(url+'/revisao-profissional',{method:'POST',headers:{...headers,'Content-Type':'application/json',Authorization:'Bearer '+auth,...extra},body:JSON.stringify(dados)});
 assert.equal((await revisar({acao:'listar'},'errado')).status,403);
 assert.equal((await revisar({acao:'listar'},token,{Origin:origem})).status,403);
 let lista=await (await revisar({acao:'listar'})).json();assert.equal(lista.profissionais[0].status,'pendente');assert.ok(!JSON.stringify(lista).includes('senha'));
 assert.equal((await revisar({acao:'aprovar',crp:cred.crp})).status,400);
 assert.equal((await (await revisar({acao:'aprovar',crp:cred.crp,verificado:true})).json()).status,'aprovado');
 const login=await op(c,'entrar',{papel:'profissional',modo:'profissional',aceitou:true,crp:cred.crp,senha:cred.senha});assert.ok(login.ok);
 assert.equal((await (await revisar({acao:'revogar',crp:cred.crp})).json()).status,'revogado');
});

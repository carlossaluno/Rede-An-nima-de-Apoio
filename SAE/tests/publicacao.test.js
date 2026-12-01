const { test } = require('node:test');
const assert = require('node:assert/strict');
const { once } = require('node:events');
const { createServer } = require('node:net');
const http = require('node:http');
const { join } = require('node:path');
const { io } = require('socket.io-client');
const { servidor } = require('./servidor');
const origem='https://elo.example.test', host='elo.example.test';
async function portaLivre(){const s=createServer();s.listen(0,'127.0.0.1');await once(s,'listening');const p=s.address().port;await new Promise(r=>s.close(r));return p;}
async function ambiente(t, extras={}){const porta=await portaLivre();await servidor(t,{PORT:String(porta),PUBLIC_ORIGIN:origem,PROXY_LOOPBACK:'1',CLOUDFLARE_TUNNEL:'1',ELO_CHAMADAS:'1',ELO_CHAMADAS_PUBLICAS:'1',CF_TURN_KEY_ID:'',CF_TURN_API_TOKEN:'',...extras});return `http://127.0.0.1:${porta}`;}
async function cliente(t,url,ip){const s=io(url,{autoConnect:false,reconnection:false,forceNew:true,transports:['websocket'],extraHeaders:{Host:host,Origin:origem,'CF-Connecting-IP':ip}});t.after(()=>s.disconnect());const pronto=once(s,'connect',{signal:AbortSignal.timeout(5000)});s.connect();await pronto;return s;}
const op=(s,e,d={})=>s.timeout(12000).emitWithAck(e,d);
const evento=(s,e)=>once(s,e,{signal:AbortSignal.timeout(5000)}).then(([d])=>d);
async function parear(t,url){const a=await cliente(t,url,'192.0.2.1'),b=await cliente(t,url,'192.0.2.2');await op(a,'entrar',{papel:'estudante',aceitou:true});const p=evento(a,'pareado');const r=await op(b,'entrar',{papel:'ouvinte',aceitou:true});await p;return {a,b,sala:r.estado.sala,chamadas:r.estado.chamadas};}
test('proxy HTTPS simulado: chat externo e TURN após consentimento', {timeout:30000},async t=>{
  const url=await ambiente(t,{CF_TURN_KEY_ID:'teste',CF_TURN_API_TOKEN:'segredo-servidor',NODE_OPTIONS:`--require=${join(__dirname,'fixtures','turn-simulado.cjs')}`});
  const inicio=await new Promise((resolve,reject)=>http.get(url,{headers:{Host:host}},r=>{r.resume();resolve(r);}).on('error',reject));assert.equal(inicio.statusCode,200);assert.match(inicio.headers['permissions-policy'],/camera=\(self\)/);assert.equal((await fetch(url)).status,421);
  const {a,b,sala,chamadas}=await parear(t,url);assert.equal(chamadas,true);
  const m=evento(b,'mensagem');assert.ok((await op(a,'mensagem',{sala,texto:'Olá, tudo bem?'})).ok);assert.equal((await m).texto,'Olá, tudo bem?');
  const intruso=await cliente(t,url,'192.0.2.3');
  const convite=evento(b,'chamada_convite');const {id}=await op(a,'chamada_pedir',{sala,tipo:'video',consentiu:true});await convite;
  assert.equal((await op(a,'chamada_ice',{sala,id})).ok,false);
  assert.equal((await op(intruso,'chamada_ice',{sala,id})).ok,false);
  assert.ok((await op(b,'chamada_aceitar',{sala,id,consentiu:true})).ok);
  for(const s of [a,b]){const r=await op(s,'chamada_ice',{sala,id});assert.equal(r.iceTransportPolicy,'relay');assert.equal(r.iceServers[1].credential,'senha-temporaria');assert.ok(!JSON.stringify(r).includes('segredo-servidor'));assert.equal((await op(s,'chamada_ice',{sala,id})).ok,false);}
  const fim=evento(b,'chamada_fim');assert.ok((await op(a,'chamada_fim',{sala,id})).ok);await fim;
  assert.equal((await op(b,'chamada_ice',{sala,id})).ok,false);
});
test('proxy HTTPS simulado: sem chaves, chat humano permanece e chamadas ficam desativadas',{timeout:20000},async t=>{const url=await ambiente(t);const {a,b,sala,chamadas}=await parear(t,url);assert.equal(chamadas,false);assert.equal((await op(a,'chamada_pedir',{sala,tipo:'voz',consentiu:true})).ok,false);const m=evento(b,'mensagem');assert.ok((await op(a,'mensagem',{sala,texto:'Olá'})).ok);await m;});

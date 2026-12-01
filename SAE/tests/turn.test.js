const { test } = require('node:test');
const assert = require('node:assert/strict');
const { criarTurn } = require('../backend-node/turn');
const env = { CF_TURN_KEY_ID: 'teste', CF_TURN_API_TOKEN: 'segredo-servidor' };
const resposta = { iceServers: [{urls:['stun:stun.cloudflare.com:3478']},{urls:['turn:turn.cloudflare.com:3478?transport=udp','turns:turn.cloudflare.com:443?transport=tcp','turn:turn.cloudflare.com:53?transport=udp'],username:'temporario',credential:'senha-curta'}] };
test('TURN gera credencial efêmera, filtra porta 53 e força relay', async()=>{
  const gerar=criarTurn(env,async(url,op)=>{assert.equal(url,'https://rtc.live.cloudflare.com/v1/turn/keys/teste/credentials/generate-ice-servers');assert.equal(op.headers.Authorization,'Bearer segredo-servidor');assert.equal(op.redirect,'error');assert.equal(JSON.parse(op.body).ttl,3900);return {ok:true,json:async()=>resposta};});
  const r=await gerar();assert.equal(r.iceTransportPolicy,'relay');assert.equal(r.iceServers[1].urls.length,2);assert.equal(r.iceServers[1].credential,'senha-curta');assert.ok(!JSON.stringify(r).includes('segredo-servidor'));
});
test('TURN falha fechado sem credenciais válidas',async()=>{
  assert.equal(criarTurn({}),null);
  await assert.rejects(criarTurn(env,async()=>({ok:false}))());
  await assert.rejects(criarTurn(env,async()=>({ok:true,json:async()=>({iceServers:[{urls:'stun:stun.cloudflare.com:3478'}]})}))());
});

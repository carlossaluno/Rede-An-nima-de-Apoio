// Exclusivamente para testes automatizados; não carregado no servidor normal.
const real = global.fetch;
global.fetch = (url, op) => {
  if (String(url).startsWith('https://rtc.live.cloudflare.com/v1/turn/keys/')) {
    return Promise.resolve(new Response(JSON.stringify({iceServers:[{urls:['stun:stun.cloudflare.com:3478']},{urls:['turns:turn.cloudflare.com:443?transport=tcp'],username:'teste-temporario',credential:'senha-temporaria'}]}), {status:201}));
  }
  return real(url,op);
};

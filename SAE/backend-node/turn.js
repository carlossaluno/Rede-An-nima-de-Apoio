// Cloudflare Realtime TURN: a chave permanente nunca sai do servidor.
const { limitar } = require('./limites');
function criarTurn(env = process.env, requisitar = fetch) {
  const id = env.CF_TURN_KEY_ID || '';
  const token = env.CF_TURN_API_TOKEN || '';
  if (!id || !token) return null;
  if (!/^[A-Za-z0-9_-]{1,128}$/.test(id) || /[\r\n]/.test(token)) throw Error('Configuração TURN inválida.');
  const limitarEmissao = limitar(120, 600000, 1);
  return async () => {
    if (!limitarEmissao('global')) throw Error('Limite de chamadas atingido.');
    const r = await requisitar(`https://rtc.live.cloudflare.com/v1/turn/keys/${id}/credentials/generate-ice-servers`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(6000),
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ ttl: 3900 })
    });
    if (!r.ok) throw Error('TURN indisponível.');
    const { iceServers } = await r.json();
    if (!Array.isArray(iceServers)) throw Error('Configuração ICE inválida.');
    // Aceita apenas endpoints oficiais, sem porta 53 (bloqueada por navegadores).
    const servidores = [];
    for (const s of iceServers) {
      const urls = (Array.isArray(s.urls) ? s.urls : [s.urls]).filter(u => typeof u === 'string' && /^(?:stun:stun\.cloudflare\.com:3478|turn:turn\.cloudflare\.com:(?:3478|443|80)\?transport=(?:udp|tcp)|turns:turn\.cloudflare\.com:(?:5349|443)\?transport=tcp)$/.test(u));
      const stun = urls.filter(u => u.startsWith('stun:'));
      const turn = urls.filter(u => !u.startsWith('stun:'));
      if (stun.length) servidores.push({ urls: stun });
      if (turn.length && typeof s.username === 'string' && s.username && typeof s.credential === 'string' && s.credential) servidores.push({ urls: turn, username: s.username, credential: s.credential });
    }
    if (!servidores.some(s => s.credential)) throw Error('TURN não retornou credenciais válidas.');
    return { iceServers: servidores, iceTransportPolicy: 'relay' };
  };
}
module.exports = { criarTurn };

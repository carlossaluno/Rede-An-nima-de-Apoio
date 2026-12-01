const { test } = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { io } = require("socket.io-client");
const { servidor } = require("./servidor");

async function cliente(t, url, extras = {}) {
  const socket = io(url, { autoConnect: false, reconnection: false, forceNew: true, ...extras });
  t.after(() => socket.disconnect());
  const resposta = once(socket, "connect", { signal: AbortSignal.timeout(4000) });
  socket.connect();
  await resposta;
  return socket;
}
const chamar = (socket, evento, dados = {}) => socket.timeout(3500).emitWithAck(evento, dados);
const esperar = (socket, evento) => new Promise((resolve, reject) => {
  const timer = setTimeout(() => { socket.off(evento, recebeu); reject(new Error("Evento ausente: " + evento)); }, 4000);
  function recebeu(dados) { clearTimeout(timer); resolve(dados); }
  socket.once(evento, recebeu);
});

test("Node e Flask integram fila, chat, reconexão, encerramento e avaliação", { timeout: 25000 }, async t => {
  const url = await servidor(t);
  const inicio = await fetch(url);
  assert.equal(inicio.status, 200);
  assert.equal(inicio.headers.get("cache-control"), "no-store");
  assert.match(inicio.headers.get("content-security-policy"), /frame-ancestors 'none'/);
  assert.equal((await fetch(url + "/interno/estado", { method: "POST" })).status, 404);
  assert.equal((await fetch(url + "/icones/heart-handshake.svg")).status, 200);
  assert.equal((await fetch(url + "/socket.io/?EIO=4&transport=polling", {
    headers: { Origin: "https://origem-nao-autorizada.example" }
  })).ok, false);

  const estudante = await cliente(t, url);
  const ouvinte = await cliente(t, url, { transports: ["websocket"] });
  const intruso = await cliente(t, url);
  const entrada = await chamar(estudante, "entrar", { papel: "estudante", aceitou: true });
  assert.equal(entrada.estado.posicao, 1);
  assert.equal((await chamar(estudante, "entrar", { papel: "estudante", aceitou: true })).codigo, "ocupada");
  assert.equal((await chamar(intruso, "retomar", { token: entrada.token })).codigo, "ocupada");
  const pareamento = esperar(estudante, "pareado");
  const atendimento = await chamar(ouvinte, "entrar", { papel: "ouvinte", aceitou: true });
  const { sala } = await pareamento;
  assert.equal(sala, atendimento.estado.sala);
  assert.equal((await chamar(intruso, "mensagem", { sala, texto: "Olá" })).codigo, "expirada");

  const digitacao = esperar(ouvinte, "digitando");
  assert.equal((await chamar(estudante, "digitando", { sala, ativo: true })).ok, true);
  assert.equal((await digitacao).ativo, true);

  let mensagensRecebidas = 0;
  let cuidadosRecebidos = 0;
  ouvinte.on("mensagem", () => { mensagensRecebidas++; });
  ouvinte.on("cuidado", () => { cuidadosRecebidos++; });
  const cuidado = esperar(estudante, "cuidado");
  assert.equal((await chamar(estudante, "mensagem", { sala, texto: "Idiota. Quero morrer." })).codigo, "moderacao");
  assert.deepEqual(await cuidado, { nivel: "critico" });
  const bloqueada = await chamar(estudante, "mensagem", { sala, texto: "<strong>marcação</strong>" });
  assert.equal(bloqueada.codigo, "moderacao");
  const recebida = esperar(ouvinte, "mensagem");
  const enviada = await chamar(estudante, "mensagem", { sala, texto: "Estou nervosa com a prova." });
  assert.equal(enviada.mensagem.minha, true);
  assert.equal((await recebida).texto, "Estou nervosa com a prova.");
  assert.equal(mensagensRecebidas, 1);
  assert.equal(cuidadosRecebidos, 0);

  const queda = esperar(ouvinte, "presenca");
  estudante.disconnect();
  assert.equal((await queda).online, false);
  await chamar(ouvinte, "mensagem", { sala, texto: "Estou aqui para ouvir." });
  const retorno = await cliente(t, url);
  const voltou = esperar(ouvinte, "presenca");
  const retomada = await chamar(retorno, "retomar", { token: entrada.token });
  assert.equal(retomada.estado.mensagens.length, 2);
  assert.equal((await voltou).online, true);

  const fimEstudante = esperar(retorno, "fim");
  const fimOuvinte = esperar(ouvinte, "fim");
  const desconectou = esperar(ouvinte, "disconnect");
  ouvinte.emit("denunciar", { sala, motivo: "abuso" }, () => {});
  assert.equal((await fimOuvinte).motivo, "denunciada");
  assert.equal(await desconectou, "io server disconnect");
  const fim = await fimEstudante;
  assert.equal(fim.motivo, "encerrada");
  assert.equal((await chamar(intruso, "retomar", { token: entrada.token })).codigo, "expirada");
  const voto = { avaliacao: fim.avaliacao, ajuda: "parcial", estrelas: 4 };
  assert.equal((await chamar(intruso, "avaliar", voto)).ok, true);
  assert.equal((await chamar(intruso, "avaliar", voto)).codigo, "expirada");

  const fila = await chamar(intruso, "entrar", { papel: "estudante", aceitou: true });
  const cancelou = esperar(intruso, "fim");
  intruso.emit("cancelar", {}, () => {});
  assert.equal((await cancelou).motivo, "cancelada");
  const novo = await cliente(t, url);
  assert.equal((await chamar(novo, "retomar", { token: fila.token })).codigo, "expirada");
});

test("Análise privada e alerta crítico sem chat de IA", { timeout: 20000 }, async t => {
  const url = await servidor(t);
  const a = await cliente(t, url);
  const b = await cliente(t, url);
  assert.equal((await chamar(a, "entrar", { papel: "estudante", modo: "ia", aceitou: true })).ok, false);
  await chamar(a, "entrar", { papel: "estudante", aceitou: true, humor: "ansioso", analise: true });
  const par = esperar(a, "pareado");
  await chamar(b, "entrar", { papel: "ouvinte", aceitou: true });
  const { sala } = await par;
  let sinaisB = 0; b.on("sinal_emocional", () => sinaisB++);
  const sinal = esperar(a, "sinal_emocional");
  assert.equal((await chamar(a, "mensagem", { sala, texto: "Estou triste, chorando e desanimada" })).ok, true);
  assert.equal((await sinal).sinal, "triste");
  assert.equal(sinaisB, 0);
  const cuidado = esperar(a, "cuidado");
  assert.equal((await chamar(a, "mensagem", { sala, texto: "Quero morrer" })).ok, true);
  assert.equal((await cuidado).nivel, "critico");
});

const { Server } = require("socket.io");
const { limitar } = require("./limites");

const INDISPONIVEL = { ok: false, codigo: "servidor", erro: "Não foi possível continuar agora. Tente novamente." };
const OCUPADA = { ok: false, codigo: "ocupada", erro: "Você já está participando de uma sessão." };
const EXPIRADA = { ok: false, codigo: "expirada", erro: "Esta sessão já terminou." };
const LIMITE = { ok: false, codigo: "limite", erro: "Aguarde alguns segundos para continuar." };

function iniciarSocket(servidor, nucleo, origemPermitida, enderecoCliente, gerarIce = async () => ({ iceServers: [], iceTransportPolicy: "all" })) {
  const conexoes = new Map();
  const limiteConexao = limitar(80, 60000);
  const limiteEntrada = limitar(30, 60000);
  const limiteEventos = limitar(300, 10000);
  const io = new Server(servidor, {
    maxHttpBufferSize: 32768,
    perMessageDeflate: false,
    pingInterval: 5000,
    pingTimeout: 5000,
    allowRequest: (pedido, autorizar) => autorizar(null,
      origemPermitida(pedido) && limiteConexao(enderecoCliente(pedido)) && io.engine.clientsCount < 400)
  });
  io.engine.use((pedido, resposta, proximo) => {
    resposta.setHeader("Cache-Control", "no-store");
    if (origemPermitida(pedido)) proximo();
    else proximo(new Error("Origem inválida."));
  });

  // A resposta do núcleo, a inscrição na sala e os eventos são aplicados na mesma ordem.
  let ultima = Promise.resolve();
  function emOrdem(tarefa) {
    const proxima = ultima.then(tarefa);
    ultima = proxima.catch(() => {});
    return proxima;
  }

  async function entregar(resultado) {
    for (const { token, evento, dados } of resultado.avisos || []) {
      const socket = conexoes.get(token);
      if (!socket?.connected) continue;
      if (evento === "pareado") await vincularSala(socket, dados);
      socket.emit(evento, dados);
      if (evento === "fim") {
        desvincular(socket);
        socket.disconnect();
      }
    }
    const { avisos, ...publico } = resultado;
    return publico;
  }

  async function vincularSala(socket, estado) {
    if (estado?.tipo !== "chat" || !socket.connected) return;
    socket.data.sala = estado.sala;
    await socket.join("elo:" + estado.sala);
  }

  function desvincular(socket) {
    const { token, sala } = socket.data;
    if (conexoes.get(token) === socket) conexoes.delete(token);
    if (sala) socket.leave("elo:" + sala);
    delete socket.data.sala;
    delete socket.data.token;
  }

  let varrendo = false;
  const relogio = setInterval(() => {
    if (varrendo) return;
    varrendo = true;
    emOrdem(async () => entregar(await nucleo.operar("expirar")))
      .catch(() => {}).finally(() => { varrendo = false; });
  }, 1000);
  servidor.once("close", () => clearInterval(relogio));

  io.on("connection", socket => {
    const limiteSocket = limitar(48, 10000, 1);
    const digitacao = limitar(8, 4000, 1);
    const limiteSinal = limitar(160, 10000, 1);
    const limiteIce = limitar(6, 60000, 1);
    const endereco = enderecoCliente(socket.request);
    let pendentes = 0;
    async function processar(acao, dados) {
      if (acao === "entrar" || acao === "retomar") {
        if (socket.data.token) return OCUPADA;
        if (!limiteEntrada(endereco)) return LIMITE;
        if (acao === "retomar") {
          if (typeof dados.token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(dados.token)) return EXPIRADA;
          if (conexoes.get(dados.token)?.connected) return OCUPADA;
        }
        const resultado = await nucleo.operar(acao, dados);
        if (resultado.ok) {
          const token = resultado.token || dados.token;
          if (socket.connected) {
            socket.data.token = token;
            conexoes.set(token, socket);
            await vincularSala(socket, resultado.estado);
          } else {
            // Se a resposta da entrada não pôde chegar, a fila não deve reter o usuário.
            const operacao = acao === "entrar" && resultado.estado.tipo === "fila" ? "cancelar" : "desconectar";
            await entregar(resultado);
            return entregar(await nucleo.operar(operacao, { token }));
          }
        }
        return entregar(resultado);
      }
      if (acao === "prof_cadastrar") {
        if (socket.data.token || !limiteEntrada(endereco)) return LIMITE;
        return entregar(await nucleo.operar(acao, dados));
      }
      if (acao === "avaliar") {
        if (socket.data.token) return OCUPADA;
        return entregar(await nucleo.operar(acao, dados));
      }
      const token = socket.data.token;
      if (!token) return EXPIRADA;
      const resultado = await entregar(await nucleo.operar(acao, { ...dados, token }));
      if (acao === "cancelar" && resultado.ok && !resultado.estado) {
        socket.emit("fim", { motivo: "cancelada" });
        desvincular(socket);
        socket.disconnect();
      }
      return resultado;
    }

    const acoes = ["entrar", "retomar", "estado", "cancelar", "mensagem", "digitando", "encerrar", "denunciar", "avaliar", "prof_cadastrar", "chamada_pedir", "chamada_aceitar", "chamada_fim", "chamada_sinal", "chamada_ice"];
    for (const acao of acoes) {
      socket.on(acao, (dados, confirmar) => {
        if (typeof confirmar !== "function") return;
        if (!dados || typeof dados !== "object" || Array.isArray(dados)) return confirmar(INDISPONIVEL);
        if (pendentes >= 12 || !(acao === "chamada_sinal" ? limiteSinal(socket.id) : limiteSocket(socket.id)) || !limiteEventos(endereco)) return confirmar(LIMITE);
        if (acao === "chamada_ice" && !limiteIce(socket.id)) return confirmar(LIMITE);
        if (acao === "digitando" && !digitacao(socket.id)) return confirmar(LIMITE);
        pendentes++;
        emOrdem(() => socket.connected ? processar(acao, dados) : EXPIRADA)
                    .then(async resultado => {
            if (acao !== "chamada_ice" || !resultado.ok) return resultado;
            // A operação externa não ocupa a fila global do chat.
            try {
              const config = await gerarIce();
              if (!socket.connected) return EXPIRADA;
              const ativo = await emOrdem(() => processar("chamada_verificar", { sala: dados.sala, id: dados.id }));
              return ativo.ok ? { ok: true, ...config } : ativo;
            } catch { return { ok: false, codigo: "turn", erro: "Não foi possível conectar ao serviço de chamadas. Continue pelo chat de texto." }; }
          })
          .then(confirmar, () => confirmar(INDISPONIVEL))
          .finally(() => { pendentes--; });
      });
    }
    socket.on("disconnect", () => {
      const token = socket.data.token;
      if (!token || conexoes.get(token) !== socket) return;
      desvincular(socket);
      emOrdem(async () => entregar(await nucleo.operar("desconectar", { token }))).catch(() => {});
    });
  });
  return io;
}

module.exports = { iniciarSocket };

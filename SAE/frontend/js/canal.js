export const socket = window.io({ autoConnect: false, reconnectionDelay: 450, reconnectionDelayMax: 2500 });

function conectar() {
  if (socket.connected) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(falhou, 4500);
    function limpar() {
      clearTimeout(timer);
      socket.off("connect", pronto);
      socket.off("connect_error", falhou);
    }
    function pronto() { limpar(); resolve(); }
    function falhou() { limpar(); reject(new Error("Não foi possível conectar ao SAE.")); }
    socket.once("connect", pronto);
    socket.once("connect_error", falhou);
    socket.connect();
  });
}

export async function chamar(acao, dados, abrir = false, prazo = 4500) {
  if (abrir) await conectar();
  if (!socket.connected) throw new Error("Sem conexão. Aguarde para tentar novamente.");
  return socket.timeout(prazo).emitWithAck(acao, dados);
}

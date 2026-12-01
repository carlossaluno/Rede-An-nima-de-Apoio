function limitar(maximo, janela, capacidade = 5000) {
  const clientes = new Map();
  return chave => {
    const agora = Date.now();
    if (!clientes.has(chave) && clientes.size >= capacidade) {
      for (const [item, registro] of clientes) {
        if (registro.expira <= agora) clientes.delete(item);
      }
      if (clientes.size >= capacidade) return false;
    }
    let registro = clientes.get(chave);
    if (!registro || registro.expira <= agora) {
      registro = { total: 0, expira: agora + janela };
      clientes.set(chave, registro);
    }
    return ++registro.total <= maximo;
  };
}

module.exports = { limitar };

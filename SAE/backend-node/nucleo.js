const { spawn } = require("node:child_process");
const { randomBytes } = require("node:crypto");
const { existsSync } = require("node:fs");
const { join, resolve } = require("node:path");
const { createInterface } = require("node:readline");

async function iniciarNucleo() {
  const raiz = resolve(__dirname, "..");
  const venv = process.platform === "win32"
    ? join(raiz, ".venv", "Scripts", "python.exe")
    : join(raiz, ".venv", "bin", "python");
  const python = process.env.ELO_PYTHON || (existsSync(venv) ? venv : process.platform === "win32" ? "python" : "python3");
  const segredo = randomBytes(32).toString("hex");
  const { CF_TURN_KEY_ID, CF_TURN_API_TOKEN, ELO_REVISAO_TOKEN, ...envNucleo } = process.env;
  const processo = spawn(python, ["-u", join(raiz, "backend-python", "app.py")], {
    env: { ...envNucleo, ELO_SEGREDO_INTERNO: segredo },
    stdio: ["ignore", "pipe", "ignore"],
    windowsHide: true
  });
  let porta;
  try {
    porta = await new Promise((resolvePorta, reject) => {
      const saida = createInterface({ input: processo.stdout });
      const timer = setTimeout(() => reject(new Error("Prazo de inicialização excedido.")), 15000);
      const falhou = () => termina(new Error("Confira o Python e as dependências em backend-python/requirements.txt."));
      function termina(erro, valor) {
        clearTimeout(timer);
        saida.close();
        processo.removeListener("exit", falhou);
        if (erro) reject(erro);
        else resolvePorta(valor);
      }
      processo.once("error", falhou);
      processo.once("exit", falhou);
      saida.once("line", linha => {
        const numero = Number(linha);
        if (Number.isInteger(numero) && numero > 0 && numero <= 65535) termina(null, numero);
        else falhou();
      });
    });
  } catch (erro) {
    processo.kill();
    throw erro;
  }

  return {
    processo,
    parar: () => processo.kill(),
    async operar(acao, dados = {}) {
      const resposta = await fetch("http://127.0.0.1:" + porta + "/interno/" + acao, {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Elo-Interno": segredo },
        body: JSON.stringify(dados),
        signal: AbortSignal.timeout(2500)
      });
      if (!resposta.ok) throw new Error("Falha na comunicação interna.");
      return resposta.json();
    }
  };
}

module.exports = { iniciarNucleo };

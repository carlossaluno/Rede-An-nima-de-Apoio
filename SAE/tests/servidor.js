const { spawn } = require("node:child_process");
const { createInterface } = require("node:readline");
const { once } = require("node:events");
const { join } = require("node:path");

async function servidor(t, opcoes = {}) {
  const processo = spawn(process.execPath, [join(__dirname, "..", "backend-node", "server.js")], {
    env: {
      ...process.env,
      HOST: "127.0.0.1", PORT: "0", TLS_CERT: "", TLS_KEY: "", PUBLIC_ORIGIN: "", PROXY_LOOPBACK: "", CLOUDFLARE_TUNNEL: "", ELO_CHAMADAS_PUBLICAS: "", CF_TURN_KEY_ID: "", CF_TURN_API_TOKEN: "",
      ...opcoes
    },
    stdio: ["ignore", "pipe", "pipe"],
    windowsHide: true
  });
  let erros = "";
  processo.stderr.setEncoding("utf8");
  processo.stderr.on("data", parte => { erros += parte; });
  t.after(async () => {
    // Em Windows o encerramento forçado não chama os handlers do runtime.
    if (processo.exitCode !== null) return;
    if (process.platform === "win32") {
      const tarefa = spawn("taskkill.exe", ["/PID", String(processo.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore" });
      await once(tarefa, "exit");
    } else {
      processo.kill();
      await once(processo, "exit");
    }
  });
  const linhas = createInterface({ input: processo.stdout });
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => terminar(new Error("Servidor indisponível. " + erros)), 15000);
    function terminar(erro, url) {
      clearTimeout(timer);
      linhas.close();
      if (erro) reject(erro);
      else resolve(url);
    }
    processo.once("error", terminar);
    processo.once("exit", () => terminar(new Error("Servidor encerrado. " + erros)));
    linhas.on("line", linha => {
      const prefixo = "SAE disponível em ";
      if (linha.startsWith(prefixo)) terminar(null, linha.slice(prefixo.length));
    });
  });
}

module.exports = { servidor };

const express = require("express");
const helmet = require("helmet");
const http = require("node:http");
const https = require("node:https");
const { timingSafeEqual } = require("node:crypto");
const { readFileSync } = require("node:fs");
const { dirname, join, resolve } = require("node:path");
const { iniciarNucleo } = require("./nucleo");
const { iniciarSocket } = require("./socket");
const { limitar } = require("./limites");
const { criarTurn } = require("./turn");

async function iniciar() {
  const raiz = resolve(__dirname, "..");
  const frontend = join(raiz, "frontend");
  const app = express();
  const { TLS_CERT, TLS_KEY, PROXY_LOOPBACK } = process.env;
  const render = process.env.RENDER === "true";
  const PUBLIC_ORIGIN = render ? process.env.RENDER_EXTERNAL_URL : process.env.PUBLIC_ORIGIN;
  if (render && (!PUBLIC_ORIGIN || !/^https:\/\/[a-z0-9-]+\.onrender\.com$/.test(PUBLIC_ORIGIN))) {
    throw new Error("Render não forneceu uma origem HTTPS válida.");
  }
  if (Boolean(TLS_CERT) !== Boolean(TLS_KEY)) throw new Error("Configure TLS_CERT e TLS_KEY juntos.");
  const tls = Boolean(TLS_CERT);
  const proxy = render || PROXY_LOOPBACK === "1";
  const host = render ? "0.0.0.0" : process.env.HOST || "127.0.0.1";
  const porta = Number(process.env.PORT || (render ? 10000 : 3000));
  const esquema = tls || proxy ? "https" : "http";
  const publica = PUBLIC_ORIGIN ? new URL(PUBLIC_ORIGIN) : null;
  if (process.env.CLOUDFLARE_TUNNEL === "1" && (!proxy || !publica || publica.hostname.toLowerCase().startsWith("seu-endereco."))) throw new Error("Configure PUBLIC_ORIGIN com o endereço HTTPS real do túnel.");
  if (publica && (publica.origin !== PUBLIC_ORIGIN || publica.protocol !== esquema + ":")) {
    throw new Error("PUBLIC_ORIGIN deve indicar a origem exata do site, incluindo o protocolo.");
  }
  if ((proxy || !["127.0.0.1", "::1"].includes(host)) && (!publica || esquema !== "https")) {
    throw new Error("O acesso externo exige HTTPS e PUBLIC_ORIGIN.");
  }
  if (proxy && !render && !["127.0.0.1", "::1"].includes(host)) {
    throw new Error("Em modo proxy, mantenha o Node.js em loopback.");
  }

  const servidor = tls
    ? https.createServer({ cert: readFileSync(TLS_CERT), key: readFileSync(TLS_KEY) }, app)
    : http.createServer(app);
  const enderecoCliente = pedido => {
    const encaminhado = !render && process.env.CLOUDFLARE_TUNNEL === "1" ? pedido.headers["cf-connecting-ip"] : pedido.headers["x-forwarded-for"];
    return (proxy && typeof encaminhado === "string" ? encaminhado.split(",").at(-1).trim() : null)
      || pedido.socket.remoteAddress || "local";
  };
  function permitirHost(pedido) {
    const recebido = pedido.headers.host;
    if (publica) return recebido === publica.host;
    const p = servidor.address()?.port;
    const sufixo = p === (tls ? 443 : 80) ? "" : ":" + p;
    return ["localhost", "127.0.0.1", "[::1]"].some(nome => recebido === nome + sufixo);
  }
  function permitirOrigem(pedido) {
    const origem = pedido.headers.origin;
    const sitio = pedido.headers["sec-fetch-site"];
    if (!permitirHost(pedido) || (sitio && !["same-origin", "none"].includes(sitio))) return false;
    return !origem || origem === esquema + "://" + pedido.headers.host;
  }

  app.disable("x-powered-by");
  app.use((_pedido, resposta, proximo) => { resposta.set("Permissions-Policy", "camera=(self), microphone=(self), geolocation=(self)"); proximo(); });
  app.set("etag", false);
  app.use(helmet({
    strictTransportSecurity: tls || proxy ? undefined : false,
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'none'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'"],
        fontSrc: ["'self'"],
        mediaSrc: ["'self'", "blob:"],
        connectSrc: ["'self'", (esquema === "https" ? "wss://" : "ws://") + (publica?.host || (host === "::1" ? "[::1]" : host) + (porta ? ":" + porta : ":*")),
          ...(!publica && host !== "::1" ? [(esquema === "https" ? "wss://" : "ws://") + "localhost" + (porta ? ":" + porta : ":*")] : [])],
        baseUri: ["'none'"],
        formAction: ["'self'"],
        frameAncestors: ["'none'"],
        upgradeInsecureRequests: null
      }
    },
    referrerPolicy: { policy: "no-referrer" }
  }));
  const limiteHttp = limitar(240, 60000);
  const limiteAssets = limitar(1200, 60000);
  app.use((pedido, resposta, proximo) => {
    if (!permitirHost(pedido)) return resposta.status(421).send("Endereço inválido.");
    const arquivo = /^\/(?:icones|assets|css|js)\//.test(pedido.path);
    const limite = arquivo ? limiteAssets : limiteHttp;
    if (!limite(enderecoCliente(pedido))) return resposta.status(429).send("Aguarde e tente novamente.");
    if (!arquivo) resposta.set("Cache-Control", "no-store");
    proximo();
  });

  app.get("/saude", (_pedido, resposta) => resposta.json({ ok: true }));
  // Revisão institucional opcional, apenas via cliente CLI autorizado e HTTPS do Render.
  // Não há acesso a conversas ou a senhas de profissionais.
  const chaveRevisao = process.env.ELO_REVISAO_TOKEN || "";
  const limiteRevisao = limitar(60, 60000, 1);
  if (render && /^[A-Za-z0-9_-]{43,128}$/.test(chaveRevisao)) {
    app.post("/revisao-profissional", (pedido, resposta, proximo) => {
      if (!limiteRevisao("global")) return resposta.sendStatus(429);
      const esperado = Buffer.from("Bearer " + chaveRevisao);
      const recebido = Buffer.from(pedido.headers.authorization || "");
      if (recebido.length !== esperado.length || !timingSafeEqual(recebido, esperado)) return resposta.sendStatus(403);
      if (pedido.headers.origin || pedido.headers["sec-fetch-site"]) return resposta.sendStatus(403);
      proximo();
    }, express.json({ limit: "2kb" }), async (pedido, resposta) => {
      try {
        const dados = pedido.body;
        if (!dados || typeof dados !== "object" || Array.isArray(dados)) return resposta.sendStatus(400);
        const resultado = await nucleo.operar("revisao_profissional", dados);
        resposta.status(resultado.ok ? 200 : 400).json(resultado);
      } catch { resposta.sendStatus(503); }
    });
  }
  app.use("/icones", express.static(join(dirname(require.resolve("lucide/package.json")), "icons"), { index: false, maxAge: "7d" }));
  for (const pasta of ["css", "js", "assets"]) {
    app.use("/" + pasta, express.static(join(frontend, pasta), { index: false, redirect: false, maxAge: "5m" }));
  }
  app.get(["/", "/index.html", "/fila", "/chat", "/sobre", "/bem-estar", "/avaliacao", "/profissionais"], (_pedido, resposta) => {
    resposta.sendFile(join(frontend, "index.html"), { cacheControl: false });
  });
  app.use((_pedido, resposta) => resposta.status(404).send("Página não encontrada."));
  app.use((_erro, _pedido, resposta, _proximo) => resposta.status(500).send("Ocorreu um erro. Tente novamente."));

  const externo = Boolean(publica || proxy || !["127.0.0.1", "::1"].includes(host));
  const turn = externo && process.env.ELO_CHAMADAS === "1" && process.env.ELO_CHAMADAS_PUBLICAS === "1" ? criarTurn() : null;
  // Falha fechada: não oferece chamadas externas sem TURN e opt-in explícito.
  if (externo && !turn) {
    if (process.env.ELO_CHAMADAS_PUBLICAS === "1") console.warn("Chamadas externas desativadas: confira ELO_CHAMADAS e as credenciais TURN.");
    process.env.ELO_CHAMADAS = "0";
  }
  const ice = turn || (async () => ({ iceServers: [], iceTransportPolicy: "all" }));
  const nucleo = await iniciarNucleo();
  const io = iniciarSocket(servidor, nucleo, permitirOrigem, enderecoCliente, ice);
  let fechando = false;
  function parar() {
    if (fechando) return;
    fechando = true;
    io.close();
    nucleo.parar();
  }
  process.once("SIGINT", parar);
  process.once("SIGTERM", parar);
  process.once("exit", () => nucleo.parar());
  nucleo.processo.once("exit", () => {
    if (fechando) return;
    console.error("O núcleo parou. Reinicie o SAE.");
    process.exitCode = 1;
    parar();
  });
  servidor.once("error", erro => {
    console.error(erro.code === "EADDRINUSE" ? "A porta já está em uso." : "O servidor não pôde iniciar.");
    process.exitCode = 1;
    parar();
  });
  const endereco = host === "::1" ? "[::1]" : host;
  servidor.listen(porta, host, () => {
    console.log("SAE disponível em " + (publica?.origin || esquema + "://" + endereco + ":" + servidor.address().port));
  });
}

iniciar().catch(erro => {
  console.error("Não foi possível iniciar o SAE. " + erro.message);
  process.exitCode = 1;
});

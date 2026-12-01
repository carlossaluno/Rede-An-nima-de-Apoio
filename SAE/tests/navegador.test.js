const { test } = require("node:test");
const assert = require("node:assert/strict");
const { mkdir } = require("node:fs/promises");
const { chromium } = require("playwright");
const { servidor } = require("./servidor");

async function navegador(t) {
  const opcoes = process.env.ELO_CHROME ? { executablePath: process.env.ELO_CHROME } : {};
  const browser = await chromium.launch(opcoes);
  t.after(() => browser.close());
  return browser;
}

async function participar(pagina, papel) {
  await pagina.getByRole("button", { name: papel }).click();
  if (papel === "Oferecer apoio") await pagina.getByText("Guia para ouvintes").waitFor();
  await pagina.getByRole("checkbox", { name: "Li e aceito os combinados." }).check();
  await pagina.getByRole("button", { name: "Entrar na fila" }).click();
}

const verificarLargura = async (pagina, largura) => {
  const medidas = await pagina.evaluate(() => ({
    total: document.documentElement.scrollWidth,
    viewport: document.documentElement.clientWidth,
    visivel: [...document.querySelectorAll("main button:not([hidden])")].filter(elemento => elemento.offsetWidth)
      .every(elemento => elemento.getBoundingClientRect().height >= 44)
  }));
  assert.equal(medidas.viewport, largura);
  assert.ok(medidas.total <= largura, "rolagem horizontal em " + pagina.url() + " com " + largura + "px");
  assert.ok(medidas.visivel, "alvo de toque pequeno em " + pagina.url() + " com " + largura + "px");
};

test("sete larguras na página inicial, sobre, bem-estar, fila e avaliação", { timeout: 60000 }, async t => {
  const url = await servidor(t);
  const browser = await navegador(t);
  const contexto = await browser.newContext({ colorScheme: "light", reducedMotion: "reduce" });
  const pagina = await contexto.newPage();
  pagina.setDefaultTimeout(10000);
  const erros = [];
  pagina.on("pageerror", erro => erros.push(erro.message));
  pagina.on("console", evento => { if (evento.type() === "error") erros.push(evento.text()); });
  const larguras = [320, 375, 480, 768, 1024, 1440, 1920];
  for (const largura of larguras) {
    await pagina.setViewportSize({ width: largura, height: 850 });
    for (const rota of ["/", "/sobre", "/bem-estar", "/avaliacao", "/profissionais"]) {
      const resposta = await pagina.goto(url + rota);
      assert.equal(resposta.status(), 200, "falha ao carregar " + rota + " em " + largura + "px");
      await pagina.locator("h1:visible").waitFor();
      await verificarLargura(pagina, largura);
    }
    await pagina.goto(url);
    assert.ok(await pagina.locator(".hero img").evaluate(img => img.complete && img.naturalWidth > 0));
    if (largura < 1024) {
      await pagina.getByRole("button", { name: "Abrir menu" }).click();
      await pagina.getByRole("navigation", { name: "Principal" }).getByText("Bem-estar").waitFor();
      await pagina.keyboard.press("Escape");
    }
    await participar(pagina, "Buscar apoio");
    await pagina.getByText("Posição aproximada: 1").waitFor();
    await verificarLargura(pagina, largura);
    await pagina.getByRole("button", { name: "Cancelar busca" }).click();
    await pagina.getByRole("button", { name: "Buscar apoio" }).waitFor();
  }

  await pagina.goto(url + "/bem-estar");
  await pagina.getByRole("button", { name: "Iniciar", exact: true }).click();
  await pagina.getByText("Inspire suavemente").waitFor();
  await pagina.getByRole("button", { name: "Pausar" }).click();
  await pagina.getByText("Pausa", { exact: true }).waitFor();
  await pagina.getByRole("button", { name: "Retomar" }).click();
  await pagina.getByRole("button", { name: "Encerrar", exact: true }).click();
  await pagina.getByText("Tudo pronto").waitFor();
  await pagina.getByRole("button", { name: "Ativar modo escuro" }).click();
  await pagina.reload();
  assert.equal(await pagina.evaluate(() => document.documentElement.dataset.tema), "escuro");
  assert.deepEqual(await pagina.evaluate(() => Object.keys(localStorage)), ["elo-tema"]);
  assert.deepEqual(erros, []);

  if (process.env.ELO_CAPTURAR === "1") {
    await mkdir("test-results", { recursive: true });
    await pagina.getByRole("button", { name: "Ativar modo claro" }).click();
    await pagina.setViewportSize({ width: 1440, height: 1000 });
    await pagina.goto(url);
    await pagina.screenshot({ path: "test-results/inicio-desktop.png", fullPage: true });
    await pagina.setViewportSize({ width: 375, height: 800 });
    await pagina.screenshot({ path: "test-results/inicio-celular.png", fullPage: true });
  }
});

test("duas sessões independentes no Chrome trocam mensagens e limpam o chat", { timeout: 60000 }, async t => {
  const url = await servidor(t);
  const browser = await navegador(t);
  const contextoA = await browser.newContext({ viewport: { width: 320, height: 720 } });
  const contextoB = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const a = await contextoA.newPage();
  const b = await contextoB.newPage();
  await Promise.all([a.goto(url), b.goto(url)]);
  await participar(a, "Buscar apoio");
  await a.getByText("Posição aproximada: 1").waitFor();
  const segundaAba = await contextoA.newPage();
  await segundaAba.goto(url);
  await participar(segundaAba, "Buscar apoio");
  await segundaAba.getByText("Você já participa em outra aba deste navegador.").waitFor();
  await segundaAba.close();

  await participar(b, "Oferecer apoio");
  await a.getByRole("heading", { name: /^Ouvinte #/ }).waitFor();
  await b.getByRole("heading", { name: /^Estudante #/ }).waitFor();
  for (const largura of [320, 375, 480, 768, 1024, 1440, 1920]) {
    await a.setViewportSize({ width: largura, height: largura < 500 ? 410 : 800 });
    await verificarLargura(a, largura);
    const envio = await a.getByRole("button", { name: "Enviar", exact: true }).boundingBox();
    assert.ok(envio.y + envio.height <= (largura < 500 ? 410 : 800), "campo de envio fora do viewport");
  }
  await a.setViewportSize({ width: 320, height: 410 });
  const campoA = a.getByRole("textbox", { name: "Sua mensagem" });
  await campoA.fill("Estou nervoso com a prova.");
  await b.getByText("A outra pessoa está digitando…").waitFor();
  await campoA.press("Enter");
  await b.locator(".balao").getByText("Estou nervoso com a prova.").waitFor();
  await b.getByRole("textbox", { name: "Sua mensagem" }).fill("Estou aqui para ouvir você.");
  await b.getByRole("button", { name: "Enviar", exact: true }).click();
  await a.locator(".balao").getByText("Estou aqui para ouvir você.").waitFor();

  await campoA.fill("Idiota. Quero morrer.");
  await campoA.press("Enter");
  await a.getByText("Você merece apoio neste momento.").waitFor();
  await a.getByText("Sua mensagem não foi enviada.", { exact: false }).waitFor();
  assert.equal(await b.getByText("Você merece apoio neste momento.").isVisible(), false);
  assert.equal(await b.getByText("Idiota. Quero morrer.").isVisible(), false);
  await a.getByRole("button", { name: "Fechar aviso" }).click();

  await a.getByRole("button", { name: "Encerrar conversa" }).click();
  await a.getByRole("dialog").getByRole("button", { name: "Voltar" }).click();
  assert.ok(await campoA.isVisible());
  await a.getByRole("button", { name: "Denunciar e encerrar" }).click();
  await a.getByRole("combobox").selectOption("abuso");
  await a.getByRole("dialog").getByRole("button", { name: "Denunciar e encerrar" }).click();
  await Promise.all([a, b].map(p => p.getByRole("heading", { name: "Conversa encerrada" }).waitFor()));
  for (const p of [a, b]) {
    assert.equal(await p.locator(".balao").count(), 0);
    assert.equal(await p.locator("#chat-texto").inputValue(), "");
    assert.deepEqual(await p.evaluate(() => [localStorage.length, sessionStorage.length, document.cookie]), [0, 0, ""]);
  }
  for (const largura of [320, 375, 480, 768, 1024, 1440, 1920]) {
    await a.setViewportSize({ width: largura, height: 850 });
    await verificarLargura(a, largura);
  }
  await a.getByRole("radio", { name: "Sim, ajudou bastante." }).check();
  await a.getByRole("radio", { name: "5 estrelas" }).check();
  await a.getByRole("button", { name: "Enviar avaliação" }).click();
  await a.getByText("Obrigado por avaliar.", { exact: false }).waitFor();
  await b.getByRole("link", { name: "Voltar ao início", exact: true }).click();
  await b.getByRole("button", { name: "Buscar apoio" }).waitFor();
});

test("chat de IA local no navegador sem outro usuário, responsivo e com avaliação", { timeout: 60000 }, async t => {
  const url = await servidor(t, { ELO_IA_MODELO: "" });
  const browser = await navegador(t);
  const pagina = await browser.newPage({ viewport: { width: 375, height: 720 } });
  pagina.setDefaultTimeout(6000);
  await pagina.goto(url);
  await pagina.getByRole("button", { name: "Conversar com IA", exact: true }).click();
  await pagina.getByRole("checkbox", { name: "Li e aceito os combinados." }).check();
  await pagina.getByRole("button", { name: "Iniciar conversa com IA" }).click();
  await pagina.getByRole("heading", { name: "SAE IA — Assistente virtual" }).waitFor();
  await pagina.locator("#chat-aviso-ia").waitFor();
  for (const largura of [320, 375, 480, 768, 1024, 1440, 1920]) {
    const altura = largura < 500 ? 410 : 800;
    await pagina.setViewportSize({ width: largura, height: altura });
    await verificarLargura(pagina, largura);
    const envio = await pagina.getByRole("button", { name: "Enviar", exact: true }).boundingBox();
    assert.ok(envio.y + envio.height <= altura, "campo de envio fora do viewport");
  }
  await pagina.setViewportSize({ width: 375, height: 720 });
  const campo = pagina.getByRole("textbox", { name: "Sua mensagem" });
  await campo.fill("Estou preocupado com a prova.");
  await campo.press("Enter");
  await pagina.locator(".balao").getByText("As demandas escolares", { exact: false }).waitFor();
  await campo.fill("Quero morrer.");
  await campo.press("Enter");
  await pagina.locator("#chat-cuidado").waitFor();
  await pagina.locator(".balao").getByText("CVV atende", { exact: false }).waitFor();
  await pagina.getByRole("button", { name: "Fechar aviso" }).click();
  await pagina.getByRole("button", { name: "Encerrar conversa" }).click();
  await pagina.getByRole("dialog").getByRole("button", { name: "Encerrar conversa" }).click();
  await pagina.getByRole("heading", { name: "Conversa encerrada" }).waitFor();
  assert.equal(await pagina.locator(".balao").count(), 0);
  assert.equal(await campo.inputValue(), "");
  await pagina.getByRole("radio", { name: "Sim, ajudou bastante." }).check();
  await pagina.getByRole("radio", { name: "5 estrelas" }).check();
  await pagina.getByRole("button", { name: "Enviar avaliação" }).click();
  await pagina.getByText("Obrigado por avaliar.", { exact: false }).waitFor();
});

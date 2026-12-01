import { chamar, socket } from "./canal.js";
import { iniciarChat, estadoChat, conexao, mensagem, digitando, cuidado, limparChat, sinalEmocional } from "./chat.js";
import { configurarChamadas, limparChamada, mostrarChamadas } from "./chamadas.js";
import { encerrarRespiracao } from "./bem-estar.js";

const $ = seletor => document.querySelector(seletor);
const paginas = new Map([...document.querySelectorAll("[data-pagina]")].map(elemento => [elemento.dataset.pagina, elemento]));
const regras = $("#regras");
const ajuda = $("#ajuda");
const confirmacao = $("#confirmacao");
const toast = $("#notificacao");
const menu = $("#menu");
const menuToggle = $("#menu-toggle");
const retornoSessao = document.createElement("a");
retornoSessao.className = "retorno-sessao";
retornoSessao.dataset.rota = "";
retornoSessao.hidden = true;
$("main").before(retornoSessao);

let token, estado, papel, avaliacao, acaoConfirmada, soltarAba;
let entrando = false;
let liberado = false;
let avisoTimer;
let rodada = 0;
// Coordenadas ficam somente em memória, nunca em Socket.IO, cookies ou localStorage.
let localizacao = null, tentativaLocal = 0;
const localDialog = $("#local-dialog");
function limparLocal(mensagem = "Não solicitada.") {
  tentativaLocal++;
  localizacao = null;
  $("#chat-local").hidden = true;
  $("#local-status").textContent = mensagem;
  $("#local-dados").textContent = "Nenhuma localização disponível. Informe seu endereço ou ponto de referência ao socorro.";
  $("#local-copiar").hidden = true;
}
function mostrarLocal() {
  const atual = localizacao;
  $("#local-dados").textContent = atual ? "Latitude: " + atual.latitude + " · Longitude: " + atual.longitude + " · Precisão aproximada: " + atual.precisao + " m. Confirme o endereço atual." : "Nenhuma localização disponível. Informe seu endereço ou ponto de referência ao socorro.";
  $("#local-copiar").hidden = !atual;
}
$("#local-permitir").addEventListener("click", () => {
  if (!navigator.geolocation || !window.isSecureContext) {
    limparLocal("Localização indisponível neste navegador. Você pode continuar.");
    return;
  }
  limparLocal("Solicitando sua autorização…");
  const atual = tentativaLocal;
  navigator.geolocation.getCurrentPosition(posicao => {
    if (atual !== tentativaLocal) return;
    localizacao = {latitude:posicao.coords.latitude.toFixed(5), longitude:posicao.coords.longitude.toFixed(5), precisao:Math.round(posicao.coords.accuracy)};
    $("#chat-local").hidden = false;
    $("#local-status").textContent = "Localização disponível apenas nesta página. Você pode apagá-la.";
  }, () => {
    if (atual === tentativaLocal) limparLocal("Não autorizada ou indisponível. Você pode continuar normalmente.");
  }, {maximumAge:0,timeout:10000,enableHighAccuracy:false});
});
$("#local-recusar").addEventListener("click", () => limparLocal("Você escolheu continuar sem localização."));
for (const seletor of ["#cuidado-local", "#chat-local"]) $(seletor).addEventListener("click", () => { mostrarLocal(); if (!localDialog.open) localDialog.showModal(); });
$("#local-apagar").addEventListener("click", () => limparLocal("Localização apagada."));
$("#local-copiar").addEventListener("click", async () => {
  if (!localizacao) return;
  try {
    await navigator.clipboard.writeText($("#local-dados").textContent);
    notificar("Localização copiada. Compartilhe somente com alguém de confiança ou socorro.");
  } catch { notificar("Não foi possível copiar. Você pode ler as coordenadas na tela."); }
});
$("#humor-inicial").addEventListener("change", () => { $("#checkin-ajuda").hidden = $("#humor-inicial").value !== "urgente"; });
$("#humor-final").addEventListener("change", () => {
  $("#humor-retorno").textContent = $("#humor-final").value === "urgente" ? "Se houver perigo imediato, ligue 192 ou procure uma emergência e uma pessoa de confiança. CVV 188 para apoio emocional." : $("#humor-final").value === "prefiro" ? "" : "Obrigado por reservar um momento para perceber como você está. Você pode buscar apoio novamente quando quiser.";
});
regras.addEventListener("close", () => { if (!entrando && !token) limparLocal(); });

function notificar(texto) {
  clearTimeout(avisoTimer);
  const modal = document.querySelector("dialog[open]");
  (modal || document.body).append(toast);
  toast.textContent = texto;
  toast.hidden = false;
  avisoTimer = setTimeout(() => { toast.hidden = true; }, 5500);
}

function fecharMenu() {
  menu.classList.remove("aberto");
  menuToggle.setAttribute("aria-expanded", "false");
  menuToggle.setAttribute("aria-label", "Abrir menu");
}

function atalhoSessao() {
  const rota = estado?.tipo === "chat" ? "/chat" : "/fila";
  retornoSessao.hidden = !(token || entrando) || location.pathname === rota;
  retornoSessao.href = rota;
  retornoSessao.textContent = rota === "/chat" ? "Voltar à conversa" : "Voltar à fila";
}

function navegar(destino, modo = "push", focar = true) {
  let url = new URL(destino, location.origin);
  if (url.pathname === "/chat" && estado?.tipo !== "chat") url = new URL("/", location.origin);
  if (url.pathname === "/fila" && !token && !entrando) url = new URL("/", location.origin);
  if (url.pathname === "/fila" && estado?.tipo === "chat") url = new URL("/chat", location.origin);
  const rota = paginas.has(url.pathname) ? url.pathname : "/";
  if (location.pathname + location.hash !== rota + url.hash) {
    history[modo === "push" ? "pushState" : "replaceState"](null, "", rota + url.hash);
  }
  if (document.body.dataset.pagina === "/bem-estar" && rota !== "/bem-estar") encerrarRespiracao();
  document.body.dataset.pagina = rota;
  for (const [nome, elemento] of paginas) elemento.hidden = nome !== rota;
  for (const link of menu.querySelectorAll("a")) {
    if (link.pathname === rota && link.hash === url.hash) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  }
  const titulos = { "/fila": "Fila de apoio", "/chat": "Conversa privada", "/bem-estar": "Espaço de Bem-Estar",
    "/sobre": "Sobre o projeto", "/avaliacao": "Avaliação" };
  document.title = (titulos[rota] ? titulos[rota] + " — " : "") + "SAE — Sistema de Ajuda Estudantil";
  if (rota === "/avaliacao") $("#avaliacao-form").hidden = !avaliacao;
  fecharMenu();
  atalhoSessao();
  if (focar) {
    $("main").focus({ preventScroll: true });
    const ancora = url.hash ? document.getElementById(url.hash.slice(1)) : null;
    if (ancora) { const detalhes = ancora.closest("details"); if(detalhes) detalhes.open = true; ancora.scrollIntoView(); }
    else window.scrollTo(0, 0);
  }
}

document.addEventListener("click", evento => {
  const alvo = evento.target.closest("a[data-rota], button[data-ajuda], button[data-fechar]");
  if (!alvo) return;
  if (alvo.matches("a")) {
    if (evento.ctrlKey || evento.shiftKey || evento.metaKey || evento.altKey || evento.button !== 0) return;
    evento.preventDefault();
    navegar(alvo.href);
    return;
  }
  if (alvo.hasAttribute("data-ajuda")) {
    fecharMenu();
    if (!ajuda.open) ajuda.showModal();
  } else alvo.closest("dialog").close();
});
menuToggle.addEventListener("click", () => {
  if (menu.classList.contains("aberto")) fecharMenu();
  else {
    menu.classList.add("aberto");
    menuToggle.setAttribute("aria-expanded", "true");
    menuToggle.setAttribute("aria-label", "Fechar menu");
  }
});
document.addEventListener("keydown", evento => {
  if (evento.key === "Escape" && menu.classList.contains("aberto")) {
    fecharMenu();
    menuToggle.focus();
  }
});
window.addEventListener("popstate", () => navegar(location.href, "replace"));

function solicitarAba() {
  if (!navigator.locks) return Promise.resolve(true);
  return new Promise(resolve => {
    navigator.locks.request("elo-participacao", { ifAvailable: true }, trava => {
      if (!trava) return resolve(false);
      return new Promise(soltar => {
        soltarAba = soltar;
        resolve(true);
      });
    }).catch(() => resolve(true));
  });
}

function soltarSessao() {
  rodada++;
  limparLocal();
  if (localDialog.open) localDialog.close();
  const tinhaEstado = estado?.tipo === "chat";
  token = estado = undefined;
  liberado = false;
  entrando = false;
  soltarAba?.();
  soltarAba = undefined;
  if (tinhaEstado) limparChat();
  limparChamada();
  $("#fila-nome").textContent = "";
  $("#fila-posicao").textContent = "Conectando…";
  $("#fila-nota").textContent = "O pareamento acontece automaticamente, por ordem de chegada.";
  socket.disconnect();
  atalhoSessao();
}

function finalizar(dados) {
  const estavaChat = estado?.tipo === "chat";
  if (confirmacao.open) confirmacao.close();
  const frase = {
    encerrada: "As mensagens da conversa foram apagadas do sistema.",
    denunciada: "Sua denúncia foi contabilizada e as mensagens foram apagadas do sistema.",
    desconexao: "O prazo para reconexão passou e as mensagens foram apagadas do sistema.",
    tempo: "A conversa atingiu o tempo máximo e as mensagens foram apagadas do sistema.",
    fila_expirada: "O tempo de espera terminou. Você pode iniciar uma nova busca.",
    cancelada: "Busca cancelada."
  }[dados.motivo] || "Sua participação terminou.";
  soltarSessao();
  if (estavaChat) {
    avaliacao = dados.avaliacao;
    $("#avaliacao-form").reset();
    $("#humor-retorno").textContent = "";
    $("#avaliacao-retorno").textContent = "";
    marcarEstrelas();
    $("#avaliacao-motivo").textContent = frase;
    navegar("/avaliacao", "replace");
  } else {
    navegar("/", "replace");
    notificar(frase);
  }
}

function fila(dados) {
  $("#fila-nome").textContent = "Seu apelido: " + dados.nome;
  $("#fila-posicao").textContent = "Posição aproximada: " + (dados.posicao ?? "—");
  $("#fila-nota").textContent = "Aguardando " + (dados.modo === "profissional" && dados.papel === "estudante" ? "um profissional aprovado." : dados.papel === "estudante" ? "alguém para ouvir você." : "alguém que queira conversar.");
}

function aplicarEstado(dados, seguir = false) {
  const pareou = estado?.tipo !== "chat" && dados.tipo === "chat";
  estado = dados;
  if (dados.tipo === "chat") {
    estadoChat(dados);
    mostrarChamadas(dados.chamadas);
    conexao(liberado, estado.parceiro_online);
    if (pareou || seguir || location.pathname === "/chat") {
      navegar("/chat", "replace", pareou || seguir);
      if (pareou) notificar("Alguém foi encontrado. A conversa está pronta.");
    }
  } else {
    fila(dados);
    if (seguir) navegar("/fila", "replace");
  }
  $("#fila-cancelar").disabled = !liberado;
  atalhoSessao();
}

for (const botao of document.querySelectorAll("[data-papel]")) {
  botao.addEventListener("click", () => {
    if (token || entrando) {
      navegar(estado?.tipo === "chat" ? "/chat" : "/fila");
      return;
    }
    papel = botao.dataset.papel;
    $("#prof-login").hidden = papel !== "profissional";
    for(const input of $("#prof-login").querySelectorAll("input")) {input.disabled = papel !== "profissional"; input.required = papel === "profissional"; input.value = "";}
    $("#aceite").checked = false;
    $("#guia-ouvinte").hidden = papel !== "ouvinte";
    $("#guia-ouvinte").open = papel === "ouvinte";
    limparLocal();
    $("#humor-inicial").value = "prefiro";
    $("#checkin-ajuda").hidden = true;
    $("#analise-consentimento").checked = false;
    $("#checkin-inicial").hidden = !["estudante","apoio-prof"].includes(papel);
    $("#regras-entrar").textContent = "Entrar na fila";
    regras.showModal();
  });
}

$("#regras-form").addEventListener("submit", async evento => {
  evento.preventDefault();
  if (entrando || token || !$("#aceite").checked) return;
  entrando = true;
  const atual = ++rodada;
  try {
    if (!await solicitarAba()) {
      entrando = false;
      notificar("Você já participa em outra aba deste navegador.");
      return;
    }
    regras.close();
    $("#fila-cancelar").disabled = true;
    navegar("/fila");
    const buscaApoio = ["estudante","apoio-prof"].includes(papel);
    const dados = { papel: papel === "apoio-prof" ? "estudante" : papel,
      modo: ["apoio-prof","profissional"].includes(papel) ? "profissional" : "humano", aceitou: true,
      humor: buscaApoio ? $("#humor-inicial").value : "prefiro", analise: buscaApoio && $("#analise-consentimento").checked };
    if(papel === "profissional") { dados.crp = $("#prof-crp").value.trim(); dados.senha = $("#prof-senha").value; $("#prof-senha").value = ""; }
    const resposta = await chamar("entrar", dados, true);
    if (atual !== rodada) return;
    if (!resposta.ok) throw new Error(resposta.erro);
    entrando = false;
    liberado = true;
    token = resposta.token;
    avaliacao = undefined;
    aplicarEstado(resposta.estado, true);
  } catch (erro) {
    if (atual !== rodada) return;
    soltarSessao();
    navegar(["profissional","apoio-prof"].includes(papel) ? "/profissionais" : "/", "replace");
    notificar(erro.message === "operation has timed out" ? "A conexão demorou. Tente novamente." : erro.message);
  }
});

async function operacao(acao, dados = {}) {
  try {
    const resposta = await chamar(acao, dados);
    if (!resposta.ok) {
      if (resposta.codigo === "expirada" && token) finalizar({});
      else notificar(resposta.erro);
      return null;
    }
    return resposta;
  } catch {
    if (token && socket.connected) notificar("A resposta demorou. Confira a conexão e tente novamente.");
    return null;
  }
}

let consultandoFila = false;
setInterval(async () => {
  if (consultandoFila || !token || !liberado || estado?.tipo !== "fila") return;
  consultandoFila = true;
  const atual = rodada;
  try {
    const resposta = await operacao("estado");
    if (atual === rodada && resposta?.estado.tipo === "fila" && estado?.tipo === "fila") aplicarEstado(resposta.estado);
  } finally { consultandoFila = false; }
}, 2600);

$("#fila-cancelar").addEventListener("click", async () => {
  $("#fila-cancelar").disabled = true;
  const resposta = await operacao("cancelar");
  if (resposta?.estado) aplicarEstado(resposta.estado, true);
  else if (token && !resposta) $("#fila-cancelar").disabled = !liberado;
});

socket.on("disconnect", () => {
  liberado = false;
  if (!token) return;
  if (estado?.tipo === "chat") conexao(false, estado.parceiro_online);
  else {
    $("#fila-posicao").textContent = "Reconectando…";
    $("#fila-nota").textContent = "Aguarde enquanto recuperamos sua posição.";
    $("#fila-cancelar").disabled = true;
  }
  if (!socket.active) socket.connect();
});
socket.on("connect", async () => {
  if (!token) return;
  const atual = rodada;
  try {
    const resposta = await chamar("retomar", { token });
    if (atual !== rodada) return;
    if (resposta.ok) {
      liberado = true;
      aplicarEstado(resposta.estado);
    } else if (resposta.codigo === "expirada") finalizar({});
    else {
      notificar(resposta.erro);
      agendarRetomada(atual);
    }
  } catch {
    agendarRetomada(atual);
  }
});
function agendarRetomada(atual) {
  setTimeout(() => {
    if (atual !== rodada || !token || liberado || !socket.connected) return;
    socket.disconnect();
    if (!socket.active) socket.connect();
  }, 1500);
}

socket.on("pareado", dados => { if (token) aplicarEstado(dados); });
socket.on("mensagem", dados => { if (estado?.tipo === "chat") mensagem(dados); });
socket.on("digitando", dados => { if (estado?.tipo === "chat") digitando(dados.ativo); });
socket.on("presenca", dados => {
  if (estado?.tipo !== "chat") return;
  estado.parceiro_online = dados.online;
  conexao(liberado, dados.online);
});
socket.on("sinal_emocional", dados => { if (estado?.tipo === "chat") sinalEmocional(dados.sinal); });
socket.on("cuidado", dados => {
  if (estado?.tipo !== "chat") return;
  cuidado(dados);
  if (location.pathname !== "/chat") navegar("/chat");
});
socket.on("fim", finalizar);
configurarChamadas(() => estado?.tipo === "chat" && liberado ? estado.sala : null, notificar);
$("#prof-cadastro").addEventListener("submit", async e => {
  e.preventDefault(); if(token || entrando) return notificar("Encerre a sessão antes de cadastrar.");
  const form=e.currentTarget, btn=form.querySelector("button"); btn.disabled=true;
  try {const r=await chamar("prof_cadastrar",{...Object.fromEntries(new FormData(form)),consentiu:form.elements.consentiu.checked},true); $("#prof-retorno").textContent=r.ok ? "Solicitação recebida. Aguarde a conferência institucional." : r.erro; if(r.ok)form.reset();}
  catch { $("#prof-retorno").textContent="Não foi possível enviar. Tente novamente."; }
  finally { btn.disabled=false; if(!token && !entrando)socket.disconnect(); }
});

iniciarChat(async texto => {
  if (!liberado || estado?.tipo !== "chat") return false;
  const atual = rodada;
  const resposta = await operacao("mensagem", { sala: estado.sala, texto });
  if (!resposta?.mensagem || atual !== rodada) return false;
  mensagem(resposta.mensagem);
  return true;
}, () => {
  if (liberado && estado?.tipo === "chat") chamar("digitando", { sala: estado.sala, ativo: true }).catch(() => {});
});

function confirmar(denunciar) {
  acaoConfirmada = denunciar ? "denunciar" : "encerrar";
  $("#confirmacao-form").reset();
  $("#denuncia-motivo").hidden = !denunciar;
  $("#denuncia-motivo select").required = denunciar;
  const titulo = denunciar ? "Denunciar e encerrar?" : "Encerrar a conversa?";
  $("#confirmacao-titulo").textContent = titulo;
  $("#confirmacao-botao").textContent = denunciar ? "Denunciar e encerrar" : "Encerrar conversa";
  $("#confirmacao-texto").textContent = denunciar
    ? "O motivo será contabilizado de forma agregada. A conversa será encerrada e as mensagens serão apagadas."
    : "Você e a outra pessoa sairão da sala. O histórico será apagado do sistema e você poderá avaliar a conversa.";
  confirmacao.showModal();
}
$("#chat-encerrar").addEventListener("click", () => confirmar(false));
$("#chat-denunciar").addEventListener("click", () => confirmar(true));
$("#confirmacao-form").addEventListener("submit", async evento => {
  evento.preventDefault();
  if (estado?.tipo !== "chat") return;
  const botao = $("#confirmacao-botao");
  botao.disabled = true;
  try {
    await operacao(acaoConfirmada, { sala: estado.sala, motivo: $("#denuncia-motivo select").value });
  } finally { botao.disabled = false; }
});

function marcarEstrelas() {
  const nota = Number($("#estrelas input:checked")?.value || 0);
  for (const item of document.querySelectorAll("#estrelas input")) {
    item.parentElement.classList.toggle("marcada", Number(item.value) <= nota);
  }
}
$("#estrelas").addEventListener("change", marcarEstrelas);
$("#avaliacao-form").addEventListener("submit", async evento => {
  evento.preventDefault();
  if (!avaliacao) return;
  const formulario = evento.currentTarget;
  const dados = new FormData(formulario);
  const botao = formulario.querySelector("button");
  botao.disabled = true;
  try {
    const resposta = await chamar("avaliar", { avaliacao, ajuda: dados.get("ajuda"), estrelas: Number(dados.get("estrelas")) }, true);
    if (!resposta.ok) {
      notificar(resposta.erro);
      if (resposta.codigo === "expirada") { avaliacao = undefined; formulario.hidden = true; }
      return;
    }
    avaliacao = undefined;
    formulario.reset();
    marcarEstrelas();
    formulario.hidden = true;
    $("#avaliacao-motivo").textContent = "Obrigado por avaliar. Sua resposta foi contabilizada anonimamente.";
    notificar("Avaliação recebida.");
  } catch { notificar("Não foi possível enviar agora. Tente novamente."); }
  finally { botao.disabled = false; if (!token && !entrando) socket.disconnect(); }
});

window.addEventListener("pagehide", () => { soltarSessao(); avaliacao = undefined; });
window.addEventListener("pageshow", evento => { if (evento.persisted) navegar(location.href, "replace"); });
if (location.pathname === "/avaliacao") $("#avaliacao-motivo").textContent = "A avaliação fica disponível na mesma página após o fim de uma conversa.";
navegar(location.href, "replace", Boolean(location.hash));

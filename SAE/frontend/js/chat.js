const $ = seletor => document.querySelector(seletor);
const texto = $("#chat-texto");
const lista = $("#chat-mensagens");
const rolagem = $("#chat-rolagem");
const novas = $("#chat-novas");
const ids = new Set();
const formatarHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
let digitandoTimer;
let statusAnterior;
let chatIA = false;

function irAoFim() {
  rolagem.scrollTop = rolagem.scrollHeight;
  novas.hidden = true;
}

export function mensagem(item, restaurando = false) {
  if (ids.has(item.id)) return;
  ids.add(item.id);
  const acompanhar = item.minha || rolagem.scrollHeight - rolagem.scrollTop - rolagem.clientHeight < 72;
  const balao = document.createElement("li");
  balao.className = item.minha ? "balao minha" : "balao";
  const autor = document.createElement("span");
  autor.className = "apenas-leitor";
  autor.textContent = item.minha ? "Você" : $("#chat-parceiro").textContent;
  const conteudo = document.createElement("p");
  const horario = document.createElement("time");
  conteudo.textContent = item.texto;
  horario.dateTime = item.horario;
  horario.textContent = formatarHora.format(new Date(item.horario));
  balao.append(autor, conteudo, horario);
  balao.dataset.id = String(item.id);
  const seguinte = [...lista.children].find(el => Number(el.dataset.id) > item.id);
  lista.insertBefore(balao, seguinte || null);
  if (restaurando) return;
  if (acompanhar) irAoFim();
  else novas.hidden = false;
}

export function estadoChat(estado) {
  chatIA = Boolean(estado.ia);
  $("#chat-aviso-ia").hidden = !chatIA;
  $("#chat-parceiro").textContent = estado.parceiro;
  if (chatIA) digitando(Boolean(estado.ia_digitando));
  $("#chat-voce").textContent = "Você: " + estado.nome;
  if (estado.mensagens) {
    estado.mensagens.forEach(item => mensagem(item, true));
    irAoFim();
  }
}

export function conexao(local, parceiro) {
  const status = $("#chat-status");
  const rotulo = !local ? "Reconectando…" : parceiro ? (chatIA ? "Assistente virtual local" : "Conectado") : "A outra pessoa está reconectando…";
  if (statusAnterior !== rotulo) {
    status.textContent = rotulo;
    statusAnterior = rotulo;
  }
  status.dataset.online = String(local && parceiro);
  texto.disabled = !local;
  $("#chat-enviar").disabled = !local;
  $("#chat-denunciar").disabled = !local;
  $("#chat-encerrar").disabled = !local;
  if (!local || !parceiro) digitando(false);
}

export function digitando(ativo) {
  clearTimeout(digitandoTimer);
  const elemento = $("#chat-digitando");
  elemento.textContent = ativo ? (chatIA ? "Assistente preparando uma resposta…" : "A outra pessoa está digitando…") : "";
  if (ativo && !chatIA) digitandoTimer = setTimeout(() => digitando(false), 4200);
}

export function cuidado() {
  const aviso = $("#chat-cuidado");
  aviso.hidden = false;
  $("#cuidado-titulo").textContent = "Você merece apoio neste momento.";
}

export function limparChat() {
  chatIA = false;
  $("#chat-aviso-ia").hidden = true;
  ids.clear();
  lista.replaceChildren();
  texto.value = "";
  texto.dispatchEvent(new Event("input"));
  $("#chat-cuidado").hidden = true;
  novas.hidden = true;
  digitando(false);
  $("#chat-parceiro").textContent = "Conversa privada";
  $("#chat-voce").textContent = "";
}

export function iniciarChat(enviar, sinalizar) {
  const formulario = $("#chat-form");
  let ultimoSinal = 0;
  let envio = false;
  texto.addEventListener("input", () => {
    $("#chat-contador").textContent = texto.value.length + "/500";
    if (!texto.value.trim() || Date.now() - ultimoSinal < 900) return;
    ultimoSinal = Date.now();
    sinalizar();
  });
  texto.addEventListener("keydown", evento => {
    if (evento.key === "Enter" && !evento.shiftKey && !evento.isComposing) {
      evento.preventDefault();
      formulario.requestSubmit();
    }
  });
  formulario.addEventListener("submit", async evento => {
    evento.preventDefault();
    if (envio || texto.disabled || !texto.value.trim()) return;
    envio = true;
    const conteudo = texto.value;
    try {
      const enviado = await enviar(conteudo);
      if (enviado && texto.value === conteudo) {
        texto.value = "";
        texto.dispatchEvent(new Event("input"));
      }
    } finally {
      envio = false;
    }
  });
  novas.addEventListener("click", irAoFim);
  rolagem.addEventListener("scroll", () => {
    if (rolagem.scrollHeight - rolagem.scrollTop - rolagem.clientHeight < 72) novas.hidden = true;
  }, { passive: true });
  $("#cuidado-fechar").addEventListener("click", () => {
    $("#chat-cuidado").hidden = true;
    texto.focus();
  });
}

const $ = seletor => document.querySelector(seletor);
const texto = $("#chat-texto");
const lista = $("#chat-mensagens");
const rolagem = $("#chat-rolagem");
const novas = $("#chat-novas");
const ids = new Set();
const formatarHora = new Intl.DateTimeFormat("pt-BR", { hour: "2-digit", minute: "2-digit" });
let digitandoTimer;
let statusAnterior;
const HUMOR = {bem:"Bem", neutro:"Mais ou menos", triste:"Triste", ansioso:"Ansioso(a)", sobrecarregado:"Sobrecarregado(a)", urgente:"Preciso de ajuda urgente", prefiro:"Não informado"};
const SINAIS = {triste:"Possíveis sinais de tristeza ou desânimo", ansioso:"Possíveis sinais de preocupação ou ansiedade", sobrecarregado:"Possíveis sinais de cansaço ou sobrecarga", bem:"Possíveis sinais de bem-estar", indefinido:"Sem sinal textual claro (não significa ausência de sofrimento)"};
export function sinalEmocional(sinal) { $("#chat-sinal").textContent = SINAIS[sinal] || SINAIS.indefinido; }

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
  $("#chat-emocional").hidden = !estado.analise && (!estado.humor_inicial || estado.humor_inicial === "prefiro");
  $("#chat-humor").textContent = "Você informou: " + (HUMOR[estado.humor_inicial] || HUMOR.prefiro);
  $("#chat-sinal").hidden = !estado.analise;
  sinalEmocional(estado.sinal);
  if (estado.alerta_critico) cuidado({nivel:"critico"});
  $("#chat-parceiro").textContent = estado.parceiro;
  $("#chat-voce").textContent = "Você: " + estado.nome;
  if (estado.mensagens) {
    estado.mensagens.forEach(item => mensagem(item, true));
    irAoFim();
  }
}

export function conexao(local, parceiro) {
  const status = $("#chat-status");
  const rotulo = !local ? "Reconectando…" : parceiro ? "Conectado" : "A outra pessoa está reconectando…";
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
  elemento.textContent = ativo ? "A outra pessoa está digitando…" : "";
  if (ativo) digitandoTimer = setTimeout(() => digitando(false), 4200);
}

export function cuidado(dados = {}) {
  const aviso = $("#chat-cuidado");
  aviso.hidden = false;
  const critico = dados.nivel === "critico" || aviso.dataset.nivel === "critico";
  aviso.dataset.nivel = critico ? "critico" : "atencao";
  $("#cuidado-titulo").textContent = critico ? "Alerta crítico — você merece apoio neste momento." : "Você merece apoio neste momento.";
  $("#cuidado-texto").textContent = critico ? "Se você pensa em se machucar ou está em perigo agora, procure uma pessoa de confiança e ligue 192 ou vá a uma emergência. Você também pode conversar com o CVV pelo 188. Não é necessário esperar por outra mensagem." : "Sua mensagem pode indicar sofrimento. Se precisar, procure um profissional ou adulto de confiança. CVV 188; em perigo imediato, SAMU 192.";
}

export function limparChat() {
  $("#chat-emocional").hidden = true;
  $("#chat-humor").textContent = "";
  $("#chat-sinal").textContent = "";
  delete $("#chat-cuidado").dataset.nivel;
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

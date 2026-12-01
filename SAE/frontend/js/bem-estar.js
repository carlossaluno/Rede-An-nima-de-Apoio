const $ = seletor => document.querySelector(seletor);
const fases = [
  { id: "inspirar", texto: "Inspire suavemente", tempo: 4000 },
  { id: "expirar", texto: "Solte o ar", tempo: 6000 }
];
const circulo = $("#resp-circulo");
const fase = $("#resp-fase");
const tempo = $("#resp-tempo");
const iniciar = $("#resp-iniciar");
const pausar = $("#resp-pausar");
const encerrar = $("#resp-parar");
let indice = 0;
let restante = 0;
let ate = 0;
let timer;

function atualizar() {
  if (performance.now() >= ate) {
    indice = (indice + 1) % fases.length;
    ate += fases[indice].tempo;
    if (performance.now() >= ate) ate = performance.now() + fases[indice].tempo;
  }
  const atual = fases[indice];
  circulo.dataset.fase = atual.id;
  if (fase.textContent !== atual.texto) fase.textContent = atual.texto;
  tempo.textContent = Math.ceil((ate - performance.now()) / 1000) + " s";
}

iniciar.addEventListener("click", () => {
  if (timer) return;
  ate = performance.now() + (restante || fases[indice].tempo);
  timer = setInterval(atualizar, 120);
  atualizar();
  iniciar.disabled = true;
  pausar.disabled = false;
  encerrar.disabled = false;
});
pausar.addEventListener("click", () => {
  restante = Math.max(1, ate - performance.now());
  clearInterval(timer);
  timer = undefined;
  fase.textContent = "Pausa";
  iniciar.textContent = "Retomar";
  iniciar.disabled = false;
  pausar.disabled = true;
});

export function encerrarRespiracao() {
  clearInterval(timer);
  timer = undefined;
  indice = 0;
  restante = 0;
  delete circulo.dataset.fase;
  fase.textContent = "Tudo pronto";
  tempo.textContent = "";
  iniciar.textContent = "Iniciar";
  iniciar.disabled = false;
  pausar.disabled = true;
  encerrar.disabled = true;
}
encerrar.addEventListener("click", encerrarRespiracao);

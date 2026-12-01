(() => {
  let tema;
  try { tema = localStorage.getItem("elo-tema"); } catch {}
  const escuro = matchMedia("(prefers-color-scheme: dark)");
  const raiz = document.documentElement;
  const aplicar = () => { raiz.dataset.tema = tema || (escuro.matches ? "escuro" : "claro"); };
  aplicar();
  window.addEventListener("DOMContentLoaded", () => {
    const botao = document.querySelector("#tema");
    const icone = botao.querySelector(".icone");
    function atualizar() {
      aplicar();
      const ativo = raiz.dataset.tema === "escuro";
      botao.setAttribute("aria-label", ativo ? "Ativar modo claro" : "Ativar modo escuro");
      icone.classList.toggle("i-moon", !ativo);
      icone.classList.toggle("i-sun", ativo);
    }
    botao.addEventListener("click", () => {
      tema = raiz.dataset.tema === "escuro" ? "claro" : "escuro";
      try { localStorage.setItem("elo-tema", tema); } catch {}
      atualizar();
    });
    escuro.addEventListener("change", atualizar);
    atualizar();
  });
})();

import hmac
import logging
import os
from threading import Lock

from flask import Flask, jsonify, request
from waitress import create_server

from sessions import GerenciadorDeSessoes
from security import ErroOperacao


def criar_app(segredo, gerenciador=None):
    app = Flask(__name__)
    app.config["MAX_CONTENT_LENGTH"] = 65_536
    nucleo = gerenciador or GerenciadorDeSessoes()
    trava = Lock()

    @app.errorhandler(Exception)
    def tratar_erro(erro):
        return jsonify(ok=False, erro="Falha na solicitação interna."), getattr(erro, "code", 500)

    @app.post("/interno/<acao>")
    def operar(acao):
        recebido = request.headers.get("X-Elo-Interno", "").encode()
        if not hmac.compare_digest(recebido, segredo.encode()):
            return jsonify(ok=False, erro="Acesso interno restrito."), 403
        dados = request.get_json(silent=True)
        if not isinstance(dados, dict):
            return jsonify(ok=False, erro="Dados inválidos."), 400
        with trava:
            # Operação interna separada: nunca registrada como evento Socket.IO.
            if acao == "revisao_profissional":
                try:
                    return jsonify(ok=True, **nucleo.profissionais.revisao_remota(dados))
                except ErroOperacao as erro:
                    return jsonify(ok=False, erro=str(erro))
            return jsonify(nucleo.executar(acao, dados))

    return app


if __name__ == "__main__":
    segredo = os.environ.get("ELO_SEGREDO_INTERNO")
    if not segredo:
        raise SystemExit("Inicie o núcleo por meio do servidor Node.js.")
    logging.getLogger("waitress").disabled = True
    servidor = create_server(criar_app(segredo), host="127.0.0.1", port=0, threads=2)
    print(servidor.effective_port, flush=True)
    servidor.run()

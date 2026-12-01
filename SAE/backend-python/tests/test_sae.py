from uuid import UUID

import pytest

from app import criar_app
from moderation import Moderador
from sessions import GerenciadorDeSessoes


def entrar(nucleo, papel):
    resposta = nucleo.executar("entrar", {"papel": papel, "aceitou": True})
    assert resposta["ok"]
    return resposta


@pytest.fixture
def sistema():
    agora = [10]
    nucleo = GerenciadorDeSessoes(relogio=lambda: agora[0], duracao_chat=180)
    return nucleo, agora


def par(nucleo):
    estudante = entrar(nucleo, "estudante")
    ouvinte = entrar(nucleo, "ouvinte")
    return estudante["token"], ouvinte["token"], ouvinte["estado"]["sala"]


def falar(nucleo, token, sala, texto):
    return nucleo.executar("mensagem", {"token": token, "sala": sala, "texto": texto})


def test_identificadores_imprevisiveis_e_aceite(sistema):
    nucleo, _ = sistema
    assert not nucleo.executar("entrar", {"papel": "estudante"})["ok"]
    a, b = [entrar(nucleo, "estudante") for _ in range(2)]
    assert len(a["token"]) == 43
    assert a["token"] != b["token"]
    assert UUID(hex=nucleo.usuarios[a["token"]].id).version == 4
    assert a["estado"]["nome"].startswith("Estudante #")
    assert a["estado"]["nome"] != b["estado"]["nome"]
    assert nucleo.executar("entrar", {
        "papel": "ouvinte", "aceitou": True, "token": a["token"],
    })["codigo"] == "ocupada"


def test_fifo_e_criacao_de_sala(sistema):
    nucleo, _ = sistema
    primeira = entrar(nucleo, "estudante")
    segunda = entrar(nucleo, "estudante")
    assert segunda["estado"]["posicao"] == 2
    ouvinte = entrar(nucleo, "ouvinte")
    assert ouvinte["estado"]["parceiro"] == primeira["estado"]["nome"]
    assert ouvinte["avisos"][0]["token"] == primeira["token"]
    assert UUID(hex=ouvinte["estado"]["sala"]).version == 4
    assert nucleo.executar("estado", segunda)["estado"]["posicao"] == 1
    novo = entrar(nucleo, "ouvinte")
    assert novo["estado"]["parceiro"] == segunda["estado"]["nome"]


def test_cancelamento_e_atualizacao_de_posicao(sistema):
    nucleo, _ = sistema
    anterior = entrar(nucleo, "ouvinte")
    seguinte = entrar(nucleo, "ouvinte")
    assert nucleo.executar("cancelar", anterior)["ok"]
    assert nucleo.executar("estado", anterior)["codigo"] == "expirada"
    assert nucleo.executar("estado", seguinte)["estado"]["posicao"] == 1
    assert entrar(nucleo, "estudante")["estado"]["parceiro"] == seguinte["estado"]["nome"]


def test_mensagem_textual_e_historico_privado(sistema):
    nucleo, _ = sistema
    a, b, sala = par(nucleo)
    texto = "Prova de amanhã: 3 < 5. Estou preocupada."
    resposta = falar(nucleo, a, sala, texto)
    assert resposta["mensagem"]["texto"] == texto
    assert resposta["mensagem"]["minha"]
    entregue = resposta["avisos"][0]
    assert entregue["token"] == b
    assert not entregue["dados"]["minha"]
    assert set(entregue["dados"]) == {"id", "horario", "minha", "texto"}
    historico = nucleo.executar("retomar", {"token": b})["estado"]["mensagens"]
    assert historico == [entregue["dados"]]
    assert falar(nucleo, a, sala, {"tipo": "arquivo"})["codigo"] == "texto"
    assert falar(nucleo, a, sala, "x" * 501)["codigo"] == "texto"


@pytest.mark.parametrize("texto", [
    "Você é um IMBÉCIL", "Você é IDI0T@", "i.d.i.o.t.a", "vou te bater",
    "meu nome é Pessoa", "aula@example.org", "(86) 91234-5678",
    "CPF 123.456.789-00", "<strong>olá</strong>", "javascript:",
    "Volte para seu país", "mande nudes",
])
def test_moderacao_bloqueia_abuso_html_e_dados(texto):
    assert Moderador().analisar(texto).bloqueada


@pytest.mark.parametrize("texto", [
    "Estou triste com a prova", "O computador travou", "A barraca ficou perto do burrinho.",
    "Talvez", "A disputa foi difícil", "Eu respeito você",
])
def test_moderacao_preserva_desabafo_e_palavras_comuns(texto):
    assert not Moderador().analisar(texto).bloqueada


@pytest.mark.parametrize("texto", [
    "quero morrer", "pensei em suicídio", "eu me cortei",
    "me ameaçaram", "eu sofro violência", "estou em perigo",
])
def test_sinais_de_risco_sem_diagnostico(texto):
    resultado = Moderador().analisar(texto)
    assert resultado.risco
    assert not resultado.bloqueada


def test_alerta_privado_mesmo_quando_bloqueado(sistema):
    nucleo, _ = sistema
    a, b, sala = par(nucleo)
    bloqueada = falar(nucleo, a, sala, "Idiota. Eu quero morrer.")
    assert bloqueada["codigo"] == "moderacao"
    assert bloqueada["avisos"] == [{"token": a, "evento": "cuidado", "dados": {"nivel": "critico"}}]
    assert not nucleo.banco.historico(sala)
    desabafo = falar(nucleo, a, sala, "Eu quero morrer.")
    assert desabafo["ok"]
    assert all(item["token"] == a for item in desabafo["avisos"] if item["evento"] == "cuidado")
    assert any(item["evento"] == "mensagem" and item["token"] == b for item in desabafo["avisos"])


def test_autorizacao_de_salas_e_historico(sistema):
    nucleo, _ = sistema
    a, _, sala = par(nucleo)
    outro, _, segunda = par(nucleo)
    assert falar(nucleo, outro, sala, "Olá")["codigo"] == "sala"
    assert falar(nucleo, a, segunda, "Olá")["codigo"] == "sala"
    assert nucleo.executar("retomar", {"token": sala})["codigo"] == "expirada"
    assert nucleo.executar("encerrar", {"token": outro, "sala": sala})["codigo"] == "sala"
    assert nucleo.executar("estado", {"token": outro})["estado"]["sala"] == segunda


def test_denuncia_exclui_sala_tokens_e_historico(sistema):
    nucleo, _ = sistema
    a, b, sala = par(nucleo)
    falar(nucleo, a, sala, "Estou escutando.")
    fim = nucleo.executar("denunciar", {"token": b, "sala": sala, "motivo": "abuso"})
    assert fim["ok"]
    assert not nucleo.banco.historico(sala)
    assert not nucleo.sessoes and not nucleo.usuarios
    assert nucleo.banco.conexao.execute("SELECT COUNT(*) FROM sessoes").fetchone()[0] == 0
    assert nucleo.executar("retomar", {"token": b})["codigo"] == "expirada"
    avisos = {aviso["token"]: aviso["dados"] for aviso in fim["avisos"]}
    assert avisos[a]["motivo"] == "encerrada"
    assert avisos[b]["motivo"] == "denunciada"
    assert avisos[a]["avaliacao"] != avisos[b]["avaliacao"]
    dados = {**avisos[a], "ajuda": "sim", "estrelas": 4}
    assert nucleo.executar("avaliar", dados)["ok"]
    assert not nucleo.executar("avaliar", dados)["ok"]
    contadores = nucleo.banco.conexao.execute("SELECT * FROM contadores ORDER BY grupo").fetchall()
    assert [tuple(linha) for linha in contadores] == [("ajuda", "sim", 1), ("denuncias", "abuso", 1), ("estrelas", "4", 1)]


def test_encerramento_normal_apaga_historico_e_invalida_os_dois_tokens(sistema):
    nucleo, _ = sistema
    a, b, sala = par(nucleo)
    falar(nucleo, a, sala, "Tudo bem por aqui.")
    final = nucleo.executar("encerrar", {"token": a, "sala": sala})
    assert final["ok"]
    assert {(aviso["token"], aviso["dados"]["motivo"]) for aviso in final["avisos"]} == {
        (a, "encerrada"), (b, "encerrada"),
    }
    assert not nucleo.banco.historico(sala)
    assert nucleo.executar("retomar", {"token": a})["codigo"] == "expirada"
    assert nucleo.executar("retomar", {"token": b})["codigo"] == "expirada"


def test_reconexao_recupera_chat_e_expiracao_remove_dados(sistema):
    nucleo, agora = sistema
    a, b, sala = par(nucleo)
    queda = nucleo.executar("desconectar", {"token": a})
    assert queda["avisos"][0]["dados"] == {"online": False}
    falar(nucleo, b, sala, "Vou aguardar.")
    agora[0] += 19
    retorno = nucleo.executar("retomar", {"token": a})
    assert retorno["estado"]["mensagens"][0]["texto"] == "Vou aguardar."
    assert retorno["avisos"][0]["dados"] == {"online": True}
    nucleo.executar("desconectar", {"token": a})
    agora[0] += 20
    expiracao = nucleo.executar("expirar", {})
    assert expiracao["avisos"][0]["dados"]["motivo"] == "desconexao"
    assert not nucleo.banco.historico(sala)
    assert not nucleo.executar("retomar", {"token": a})["ok"]


def test_fila_pula_desconectados_sem_perder_ordem(sistema):
    nucleo, agora = sistema
    a = entrar(nucleo, "estudante")
    nucleo.executar("desconectar", a)
    b = entrar(nucleo, "estudante")
    assert entrar(nucleo, "ouvinte")["estado"]["parceiro"] == b["estado"]["nome"]
    agora[0] += 20
    nucleo.executar("expirar", {})
    assert a["token"] not in nucleo.usuarios


def test_limite_de_mensagens(sistema):
    nucleo, agora = sistema
    a, _, sala = par(nucleo)
    for _ in range(6):
        assert falar(nucleo, a, sala, "Olá")["ok"]
    bloqueio = falar(nucleo, a, sala, "quero morrer")
    assert bloqueio["codigo"] == "limite"
    assert bloqueio["avisos"][0]["evento"] == "cuidado"
    agora[0] += 10
    assert falar(nucleo, a, sala, "Já passou.")["ok"]


def test_expiracao_automatica_limpa_chat_e_fila(sistema):
    nucleo, agora = sistema
    a, _, sala = par(nucleo)
    aguardando = entrar(nucleo, "estudante")
    falar(nucleo, a, sala, "Estou aqui.")
    agora[0] += 180
    assert nucleo.executar("expirar", {})["avisos"][0]["dados"]["motivo"] == "tempo"
    assert not nucleo.banco.historico(sala)
    agora[0] += 420
    assert nucleo.executar("expirar", {})["avisos"][0]["dados"]["motivo"] == "fila_expirada"
    assert aguardando["token"] not in nucleo.usuarios


def test_api_interna_exige_segredo_e_json_valido(sistema):
    nucleo, _ = sistema
    cliente = criar_app("segredo-de-teste", nucleo).test_client()
    assert cliente.post("/interno/expirar", json={}).status_code == 403
    headers = {"X-Elo-Interno": "segredo-de-teste"}
    assert cliente.post("/interno/expirar", json=[], headers=headers).status_code == 400
    assert cliente.post("/interno/expirar", json={}, headers=headers).json["ok"]

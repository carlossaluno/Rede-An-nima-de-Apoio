"""Testes do classificador local e da proteção de dados."""
from analise_emocional import analisar_emocao
from moderation import Moderador
from sessions import GerenciadorDeSessoes


def abrir(n, analise=True, humor="ansioso"):
    a = n.executar("entrar", dict(papel="estudante", aceitou=True, humor=humor, analise=analise))
    b = n.executar("entrar", dict(papel="ouvinte", aceitou=True))
    return a["token"], b["token"], b["estado"]["sala"]


def enviar(n, a, sala, texto):
    return n.executar("mensagem", dict(token=a, sala=sala, texto=texto))


def test_classificador_local():
    assert analisar_emocao("Estou triste, chorando e desanimada") == "triste"
    assert analisar_emocao("Estou ansiosa e nervosa com a prova") == "ansioso"
    assert analisar_emocao("Oi") == "indefinido"
    assert analisar_emocao("Não estou triste") == "indefinido"


def test_chat_ia_desativado():
    n = GerenciadorDeSessoes()
    r = n.executar("entrar", dict(papel="estudante", modo="ia", aceitou=True))
    assert not r["ok"] and not n.sessoes and not n.usuarios


def test_checkin_analise_privada_e_descarte():
    n = GerenciadorDeSessoes()
    a, b, sala = abrir(n)
    assert n.executar("estado", {"token": a})["estado"]["humor_inicial"] == "ansioso"
    assert n.executar("estado", {"token": b})["estado"]["humor_inicial"] == "prefiro"
    r = enviar(n, a, sala, "Estou triste, chorando e desanimada")
    assert r["ok"]
    assert [x for x in r["avisos"] if x["evento"] == "sinal_emocional"] == [{"token": a, "evento": "sinal_emocional", "dados": {"sinal": "triste"}}]
    assert n.executar("estado", {"token": b})["estado"]["sinal"] == "indefinido"
    assert n.executar("encerrar", dict(token=a, sala=sala))["ok"]
    assert a not in n.usuarios and b not in n.usuarios and not n.banco.historico(sala)


def test_critico_independe_do_consentimento():
    n = GerenciadorDeSessoes()
    a, b, sala = abrir(n, analise=False)
    r = enviar(n, a, sala, "Quero morrer")
    assert r["ok"]
    assert {"token": a, "evento": "cuidado", "dados": {"nivel": "critico"}} in r["avisos"]
    assert not any(x["evento"] == "sinal_emocional" for x in r["avisos"])
    assert not any(x["evento"] == "cuidado" and x["token"] == b for x in r["avisos"])
    assert n.executar("estado", {"token": a})["estado"]["alerta_critico"]
    assert not n.executar("estado", {"token": b})["estado"]["alerta_critico"]
    assert Moderador().analisar("A morte da minha avó me deixou triste").risco
    assert not Moderador().analisar("A morte da minha avó me deixou triste").critico

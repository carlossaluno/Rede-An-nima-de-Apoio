import time
from unittest.mock import patch

from ia_local import CRISE, gerar_resposta
from sessions import GerenciadorDeSessoes


def abrir(n):
    r = n.executar('entrar', {'papel': 'estudante', 'modo': 'ia', 'aceitou': True})
    assert r['ok'] and r['estado']['ia'] and r['estado']['tipo'] == 'chat'
    return r['token'], r['estado']['sala']


def mensagem(n, token, sala, texto):
    return n.executar('mensagem', dict(token=token, sala=sala, texto=texto))


def resposta(n, token):
    for _ in range(100):
        avisos = n.executar('expirar', {})['avisos']
        for a in avisos:
            if a['evento'] == 'mensagem' and a['token'] == token:
                return a['dados']['texto']
        time.sleep(.01)
    raise AssertionError('Sem resposta do assistente')


def test_chat_ia_independente_e_descarte(monkeypatch):
    monkeypatch.setenv('ELO_IA_MODELO', '')
    n = GerenciadorDeSessoes()
    token, sala = abrir(n)
    outro, outra_sala = abrir(n)
    humano = n.executar('entrar', {'papel': 'estudante', 'aceitou': True})
    assert humano['estado']['tipo'] == 'fila'
    assert n.executar('entrar', {'papel': 'ouvinte', 'aceitou': True})['estado']['sala'] != sala
    assert not mensagem(n, outro, sala, 'Oi')['ok']
    assert mensagem(n, token, sala, 'Estou preocupado com a prova')['ok']
    assert 'escolares' in resposta(n, token)
    assert len(n.banco.historico(sala)) == 3
    assert len(n.banco.historico(outra_sala)) == 1
    n.executar('desconectar', {'token': token})
    assert len(n.executar('retomar', {'token': token})['estado']['mensagens']) == 3
    fim = n.executar('encerrar', {'token': token, 'sala': sala})
    assert fim['ok'] and len(fim['avisos']) == 1 and fim['avisos'][0]['dados']['avaliacao']
    assert not n.banco.historico(sala) and sala not in n.sessoes and token not in n.usuarios
    assert n.banco.historico(outra_sala)


def test_moderacao_e_alerta_ia(monkeypatch):
    monkeypatch.setenv('ELO_IA_MODELO', '')
    n = GerenciadorDeSessoes()
    token, sala = abrir(n)
    r = mensagem(n, token, sala, 'Idiota. Quero morrer.')
    assert not r['ok'] and any(a['evento'] == 'cuidado' for a in r['avisos'])
    r = mensagem(n, token, sala, 'Quero morrer.')
    assert r['ok'] and any(a['evento'] == 'cuidado' for a in r['avisos'])
    assert any(a['evento'] == 'mensagem' and '188' in a['dados']['texto'] for a in r['avisos'])
    assert len(n.banco.historico(sala)) == 3


def test_modelo_local_e_fallback(monkeypatch):
    monkeypatch.setenv('ELO_IA_MODELO', 'qwen2.5:1.5b')
    historico = [{'role': 'user', 'content': 'Estou triste'}]
    with patch('ia_local.build_opener') as abrir_http:
        resposta_http = abrir_http.return_value.open.return_value.__enter__.return_value
        resposta_http.read.return_value = b'{"message":{"content":"O que aconteceu hoje?"}}'
        assert gerar_resposta(historico) == 'O que aconteceu hoje?'
        req = abrir_http.return_value.open.call_args.args[0]
        assert req.full_url == 'http://127.0.0.1:11434/api/chat'
        resposta_http.read.return_value = b'{"message":{"content":"idiota"}}'
        assert gerar_resposta(historico).startswith('[Modo automático local]')
        assert gerar_resposta([{'role': 'user', 'content': 'Quero morrer'}]) == CRISE
        abrir_http.return_value.open.side_effect = OSError('offline')
        assert gerar_resposta(historico).startswith('[Modo automático local]')

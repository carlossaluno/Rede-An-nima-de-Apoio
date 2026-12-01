from uuid import uuid4
from secrets import token_urlsafe


class ErroOperacao(Exception):
    def __init__(self, codigo, mensagem):
        super().__init__(mensagem)
        self.codigo = codigo


def identificador():
    return uuid4().hex


def credencial():
    return token_urlsafe(32)


def exigir(condicao, codigo, mensagem):
    if not condicao:
        raise ErroOperacao(codigo, mensagem)

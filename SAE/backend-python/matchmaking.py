from collections import OrderedDict


class GerenciadorDeFilas:
    def __init__(self):
        self.filas = {"estudante": OrderedDict(), "ouvinte": OrderedDict(), "estudante_prof": OrderedDict(), "profissional": OrderedDict()}

    def adicionar(self, usuario):
        self.filas[usuario.fila][usuario.token] = usuario

    def remover(self, usuario):
        self.filas[usuario.fila].pop(usuario.token, None)

    def posicao(self, usuario):
        fila = self.filas[usuario.fila]
        ativos = (item.token for item in fila.values() if item.conectado)
        return next((i for i, token in enumerate(ativos, 1) if token == usuario.token), None)

    def pares_disponiveis(self):
        for nomes in (("estudante", "ouvinte"), ("estudante_prof", "profissional")):
            while True:
                par = tuple(next((u for u in self.filas[nome].values() if u.conectado), None) for nome in nomes)
                if None in par:
                    break
                for usuario in par:
                    self.remover(usuario)
                yield par

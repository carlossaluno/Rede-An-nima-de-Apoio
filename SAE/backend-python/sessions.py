import os
from collections import deque
from concurrent.futures import ThreadPoolExecutor
from threading import BoundedSemaphore
from dataclasses import dataclass, field
from datetime import datetime, timezone
from math import ceil
from time import monotonic

from database import BancoDeDados
from ia_local import SAUDACAO, CRISE, gerar_resposta, resposta_basica
from matchmaking import GerenciadorDeFilas
from moderation import Moderador
from profissionais import Profissionais
from security import ErroOperacao, credencial, exigir, identificador


@dataclass
class UsuarioAnonimo:
    papel: str
    expira: float
    id: str = field(default_factory=identificador)
    token: str = field(default_factory=credencial)
    nome: str = ""
    sala: str | None = None
    reconectar_ate: float | None = None
    modo: str = "humano"
    crp: str | None = None
    tentativas: deque = field(default_factory=deque)

    @property
    def fila(self):
        return "estudante_prof" if self.papel == "estudante" and self.modo == "profissional" else self.papel

    @property
    def conectado(self):
        return self.reconectar_ate is None


@dataclass
class Sessao:
    membros: tuple[UsuarioAnonimo, UsuarioAnonimo]
    expira: float
    id: str = field(default_factory=identificador)
    quantidade: int = 0
    tarefa_ia: object = None
    chamada: dict | None = None

    @property
    def ia(self):
        return self.membros[1].papel == "ia"

    def parceiro(self, usuario):
        primeiro, segundo = self.membros
        return segundo if primeiro.id == usuario.id else primeiro


class GerenciadorDeSessoes:
    def __init__(self, relogio=monotonic, tolerancia=20, duracao_chat=3600, profissionais=None, chamadas=None):
        self.chamadas = (os.getenv("ELO_CHAMADAS") == "1") if chamadas is None else chamadas
        self.profissionais = profissionais or Profissionais()
        self.filas = GerenciadorDeFilas()
        self.banco = BancoDeDados()
        self.moderador = Moderador()
        self.usuarios = {}
        self.sessoes = {}
        self.avaliacoes = {}
        self.relogio = relogio
        self.tolerancia = tolerancia
        self.duracao_chat = duracao_chat
        self.executor_ia = ThreadPoolExecutor(max_workers=2)
        self.vagas_ia = BoundedSemaphore(2)

    def executar(self, acao, dados):
        avisos = []
        self.expirar(avisos)
        try:
            resultado = self.operar(acao, dados, avisos)
            return {"ok": True, **resultado, "avisos": avisos}
        except ErroOperacao as erro:
            return {"ok": False, "codigo": erro.codigo, "erro": str(erro), "avisos": avisos}

    def operar(self, acao, dados, avisos):
        if acao == "expirar":
            return {}
        if acao == "prof_cadastrar":
            return self.profissionais.cadastrar(dados)
        if acao == "avaliar":
            self.avaliar(dados)
            return {}
        if acao == "entrar":
            return self.entrar(dados, avisos)
        token = dados.get("token")
        usuario = self.usuarios.get(token) if isinstance(token, str) else None
        if acao == "desconectar":
            if usuario and usuario.conectado:
                usuario.reconectar_ate = self.relogio() + self.tolerancia
                self.informar_conexao(usuario, avisos)
                if usuario.sala:
                    self.encerrar_chamada(self.sessoes[usuario.sala], avisos)
            return {}
        exigir(usuario is not None, "expirada", "Esta sessão já terminou.")
        if acao == "retomar":
            usuario.reconectar_ate = None
            self.parear(avisos, usuario)
            self.informar_conexao(usuario, avisos)
            return {"estado": self.estado(usuario)}
        exigir(usuario.conectado, "conexao", "Reconecte antes de continuar.")
        if acao == "estado":
            return {"estado": self.estado(usuario, historico=False)}
        if acao == "cancelar":
            if usuario.sala:
                return {"estado": self.estado(usuario)}
            self.remover(usuario)
            return {}
        sessao = self.sessoes.get(usuario.sala)
        exigir(sessao and dados.get("sala") == sessao.id
               and usuario.id in {membro.id for membro in sessao.membros},
               "sala", "Esta sala está indisponível para sua sessão.")
        parceiro = sessao.parceiro(usuario)
        if acao.startswith("chamada_"):
            return self.operar_chamada(acao, sessao, usuario, parceiro, dados, avisos)
        if acao == "mensagem":
            return self.enviar(sessao, usuario, parceiro, dados, avisos)
        if acao == "digitando":
            exigir(type(dados.get("ativo")) is bool, "dados", "Indicador inválido.")
            self.avisar(avisos, parceiro, "digitando", {"ativo": dados["ativo"]})
            return {}
        if acao in {"encerrar", "denunciar"}:
            if acao == "denunciar":
                motivo = dados.get("motivo")
                exigir(motivo in ("abuso", "privacidade", "outro"),
                       "dados", "Selecione um motivo.")
                self.banco.contar("denuncias", motivo)
            self.fechar(sessao, avisos, "encerrada", denunciante=usuario if acao == "denunciar" else None)
            return {}
        raise ErroOperacao("dados", "Operação inválida.")

    def entrar(self, dados, avisos):
        papel = dados.get("papel")
        modo = dados.get("modo", "humano")
        exigir((modo == "humano" and papel in ("estudante", "ouvinte")) or (modo == "ia" and papel == "estudante") or (modo == "profissional" and papel in ("estudante", "profissional")),
               "dados", "Modo de conversa inválido.")
        exigir(papel in ("estudante", "ouvinte", "profissional") and dados.get("aceitou") is True,
               "dados", "Aceite os combinados e selecione como participar.")
        if isinstance(dados.get("token"), str) and dados["token"] in self.usuarios:
            raise ErroOperacao("ocupada", "Você já está participando de uma sessão.")
        exigir(len(self.usuarios) < 200, "lotada", "O espaço está cheio. Tente mais tarde.")
        prof = self.profissionais.autenticar(dados) if papel == "profissional" else None
        if prof:
            exigir(not any(u.crp == prof["crp"] for u in self.usuarios.values()), "ocupada", "Profissional já conectado.")
        usuario = UsuarioAnonimo(papel, self.relogio() + 600, modo=modo, crp=prof["crp"] if prof else None)
        prefixo = "Estudante" if papel == "estudante" else "Ouvinte"
        nomes = {item.nome for item in self.usuarios.values()}
        codigo = usuario.id[:4].upper()
        while f"{prefixo} #{codigo}" in nomes:
            codigo = identificador()[:4].upper()
        usuario.nome = f"{prefixo} #{codigo}"
        if prof: usuario.nome = prof["nome"] + " · CRP " + prof["crp"]
        self.usuarios[usuario.token] = usuario
        if modo == "ia":
            agora = self.relogio()
            bot = UsuarioAnonimo("ia", agora + self.duracao_chat, nome="SAE IA — Assistente virtual")
            sessao = Sessao((usuario, bot), agora + self.duracao_chat)
            self.banco.abrir(sessao.id, agora)
            self.sessoes[sessao.id] = sessao
            usuario.sala = bot.sala = sessao.id
            usuario.expira = sessao.expira
            self.responder_ia(sessao, SAUDACAO, avisos, notificar=False)
        else:
            self.filas.adicionar(usuario)
            self.parear(avisos, usuario)
        return {"token": usuario.token, "estado": self.estado(usuario)}

    def parear(self, avisos, solicitante):
        for par in self.filas.pares_disponiveis():
            agora = self.relogio()
            sessao = Sessao(par, agora + self.duracao_chat)
            self.banco.abrir(sessao.id, agora)
            self.sessoes[sessao.id] = sessao
            for usuario in par:
                usuario.sala = sessao.id
                usuario.expira = sessao.expira
            for usuario in par:
                if usuario is not solicitante:
                    self.avisar(avisos, usuario, "pareado", self.estado(usuario))

    def estado(self, usuario, historico=True):
        base = {"nome": usuario.nome, "papel": usuario.papel,
                "segundos": max(0, ceil(usuario.expira - self.relogio())), "modo": usuario.modo}
        if not usuario.sala:
            return {**base, "tipo": "fila", "posicao": self.filas.posicao(usuario)}
        sessao = self.sessoes[usuario.sala]
        parceiro = sessao.parceiro(usuario)
        estado = {**base, "tipo": "chat", "sala": sessao.id,
                  "parceiro": parceiro.nome, "parceiro_online": parceiro.conectado, "profissional": parceiro.papel == "profissional", "chamadas": self.chamadas and not sessao.ia and all(u.modo == "humano" for u in sessao.membros)}
        if sessao.ia:
            estado["ia"] = True
            estado["ia_digitando"] = sessao.tarefa_ia is not None
        if historico:
            estado["mensagens"] = [
                self.mensagem_publica(dict(mensagem), usuario)
                for mensagem in self.banco.historico(sessao.id)
            ]
        return estado

    def enviar(self, sessao, usuario, parceiro, dados, avisos):
        texto = dados.get("texto")
        exigir(isinstance(texto, str) and 0 < len(texto.strip()) <= 500,
               "texto", "Escreva uma mensagem com até 500 caracteres.")
        texto = "".join(c for c in texto if c.isprintable() or c in "\n\t").strip()
        exigir(bool(texto), "texto", "Escreva uma mensagem de texto.")
        resultado = self.moderador.analisar(texto)
        if resultado.risco:
            self.avisar(avisos, usuario, "cuidado", {})
        agora = self.relogio()
        while usuario.tentativas and usuario.tentativas[0] <= agora - 10:
            usuario.tentativas.popleft()
        exigir(len(usuario.tentativas) < 6, "limite", "Aguarde alguns segundos para continuar.")
        usuario.tentativas.append(agora)
        exigir(not resultado.bloqueada, "moderacao",
               "Sua mensagem não foi enviada. Reformule com respeito e sem dados pessoais.")
        if sessao.ia:
            exigir(sessao.tarefa_ia is None or resultado.risco, "ia_ocupada", "Aguarde a resposta do assistente.")
        exigir(sessao.quantidade < (499 if sessao.ia else 500), "limite_sala", "A conversa atingiu o limite de mensagens.")
        horario = datetime.now(timezone.utc).isoformat(timespec="seconds")
        id_mensagem = self.banco.gravar(sessao.id, usuario.id, texto, horario)
        sessao.quantidade += 1
        mensagem = {"id": id_mensagem, "autor": usuario.id, "texto": texto, "horario": horario}
        if sessao.ia:
            if resultado.risco:
                self.cancelar_ia(sessao)
                self.responder_ia(sessao, CRISE, avisos)
            else:
                self.iniciar_resposta_ia(sessao, avisos)
        else:
            self.avisar(avisos, parceiro, "mensagem", self.mensagem_publica(mensagem, parceiro))
            self.avisar(avisos, parceiro, "digitando", {"ativo": False})
        return {"mensagem": self.mensagem_publica(mensagem, usuario)}

    def encerrar_chamada(self, sessao, avisos):
        if sessao.chamada:
            sessao.chamada = None
            for membro in sessao.membros:
                self.avisar(avisos, membro, "chamada_fim", {})

    def operar_chamada(self, acao, sessao, usuario, parceiro, dados, avisos):
        exigir(self.chamadas and not sessao.ia and all(u.modo == "humano" for u in sessao.membros), "chamada", "Chamadas disponíveis apenas no chat entre colegas, quando habilitadas.")
        chamada = sessao.chamada
        if acao == "chamada_pedir":
            tipo = dados.get("tipo")
            exigir(not chamada and parceiro.conectado and tipo in ("voz", "video") and dados.get("consentiu") is True, "chamada", "Não é possível iniciar a chamada.")
            sessao.chamada = {"id": identificador(), "autor": usuario.id, "tipo": tipo, "aceita": False, "ice_emitido": set(), "prazo": self.relogio() + 45}
            self.avisar(avisos, parceiro, "chamada_convite", {"id": sessao.chamada["id"], "tipo": tipo})
            return {"id": sessao.chamada["id"]}
        exigir(chamada and dados.get("id") == chamada["id"], "chamada", "Chamada indisponível.")
        if acao == "chamada_fim":
            self.encerrar_chamada(sessao, avisos); return {}
        if acao == "chamada_aceitar":
            exigir(usuario.id != chamada["autor"] and not chamada["aceita"] and dados.get("consentiu") is True, "chamada", "Consentimento inválido.")
            chamada["aceita"] = True
            for membro in sessao.membros:
                self.avisar(avisos, membro, "chamada_aceita", {"id": chamada["id"], "tipo": chamada["tipo"], "inicia": membro.id == chamada["autor"]})
            return {}
        if acao in ("chamada_ice", "chamada_verificar"):
            exigir(chamada["aceita"] and parceiro.conectado, "chamada", "A chamada ainda não foi aceita ou terminou.")
            if acao == "chamada_ice":
                exigir(usuario.id not in chamada["ice_emitido"], "chamada", "As credenciais desta chamada já foram solicitadas.")
                chamada["ice_emitido"].add(usuario.id)
            return {}
        if acao == "chamada_sinal":
            sinal = dados.get("sinal")
            exigir(chamada["aceita"] and isinstance(sinal, dict), "chamada", "A chamada ainda não foi aceita.")
            tipo = sinal.get("type")
            exigir(tipo in ("offer", "answer") and isinstance(sinal.get("sdp"), str) and len(sinal["sdp"]) <= 24000 or tipo == "ice" and isinstance(sinal.get("candidate"), dict) and len(str(sinal["candidate"])) <= 2000, "chamada", "Sinal inválido.")
            self.avisar(avisos, parceiro, "chamada_sinal", {"id": chamada["id"], "sinal": sinal})
            return {}
        raise ErroOperacao("dados", "Operação inválida.")

    def responder_ia(self, sessao, texto, avisos, notificar=True):
        usuario, bot = sessao.membros
        horario = datetime.now(timezone.utc).isoformat(timespec="seconds")
        id_mensagem = self.banco.gravar(sessao.id, bot.id, texto, horario)
        sessao.quantidade += 1
        if notificar:
            self.avisar(avisos, usuario, "mensagem", {"id": id_mensagem, "texto": texto,
                        "horario": horario, "minha": False})
            self.avisar(avisos, usuario, "digitando", {"ativo": False})

    def iniciar_resposta_ia(self, sessao, avisos):
        usuario, bot = sessao.membros
        historico = [{"role": "user" if m["autor"] == usuario.id else "assistant", "content": m["texto"]}
                     for m in self.banco.historico(sessao.id)[-24:]]
        if not self.vagas_ia.acquire(blocking=False):
            self.responder_ia(sessao, "[Modo automático local] " + resposta_basica(historico), avisos)
            return
        try:
            tarefa = self.executor_ia.submit(gerar_resposta, historico)
        except RuntimeError:
            self.vagas_ia.release()
            self.responder_ia(sessao, "[Modo automático local] " + resposta_basica(historico), avisos)
            return
        tarefa.add_done_callback(lambda _: self.vagas_ia.release())
        sessao.tarefa_ia = tarefa
        self.avisar(avisos, usuario, "digitando", {"ativo": True})

    @staticmethod
    def cancelar_ia(sessao):
        if sessao.tarefa_ia is not None:
            sessao.tarefa_ia.cancel()
            sessao.tarefa_ia = None

    def concluir_ia(self, avisos):
        for sessao in list(self.sessoes.values()):
            tarefa = sessao.tarefa_ia
            if tarefa is None or not tarefa.done():
                continue
            sessao.tarefa_ia = None
            try:
                texto = tarefa.result()
            except Exception:
                texto = "[Modo automático local] Não consegui gerar uma resposta. Você gostaria de falar mais sobre o que aconteceu?"
            self.responder_ia(sessao, texto, avisos)

    @staticmethod
    def mensagem_publica(mensagem, usuario):
        return {"id": mensagem["id"], "texto": mensagem["texto"], "horario": mensagem["horario"],
                "minha": mensagem["autor"] == usuario.id}

    @staticmethod
    def avisar(avisos, usuario, evento, dados):
        if usuario.papel != "ia" and usuario.conectado:
            avisos.append({"token": usuario.token, "evento": evento, "dados": dados})

    def informar_conexao(self, usuario, avisos):
        if usuario.sala:
            parceiro = self.sessoes[usuario.sala].parceiro(usuario)
            self.avisar(avisos, parceiro, "presenca", {"online": usuario.conectado})

    def remover(self, usuario):
        if usuario.papel != "ia": self.filas.remover(usuario)
        self.usuarios.pop(usuario.token, None)

    def fechar(self, sessao, avisos, motivo, denunciante=None):
        self.encerrar_chamada(sessao, avisos)
        self.cancelar_ia(sessao)
        self.banco.apagar(sessao.id)
        self.sessoes.pop(sessao.id)
        for usuario in sessao.membros:
            if usuario.papel == "ia":
                continue
            self.remover(usuario)
            if usuario.conectado:
                avaliacao = credencial()
                self.avaliacoes[avaliacao] = self.relogio() + 900
                razao = "denunciada" if denunciante is usuario else motivo
                self.avisar(avisos, usuario, "fim", {"motivo": razao, "avaliacao": avaliacao})

    def avaliar(self, dados):
        token, ajuda, estrelas = (dados.get(chave) for chave in ("avaliacao", "ajuda", "estrelas"))
        exigir(isinstance(token, str) and token in self.avaliacoes,
               "expirada", "Esta avaliação expirou ou já foi enviada.")
        exigir(ajuda in ("sim", "parcial", "nao") and type(estrelas) is int and 1 <= estrelas <= 5,
               "dados", "Selecione uma resposta e uma nota de uma a cinco estrelas.")
        self.banco.contar_varios([("ajuda", ajuda), ("estrelas", str(estrelas))])
        self.avaliacoes.pop(token)

    def expirar(self, avisos):
        agora = self.relogio()
        for usuario in list(self.usuarios.values()):
            if usuario.token not in self.usuarios:
                continue
            revogado = usuario.crp and not self.profissionais.ativo(usuario.crp)
            saiu = not usuario.conectado and usuario.reconectar_ate <= agora
            if revogado or saiu or usuario.expira <= agora:
                if usuario.sala:
                    self.fechar(self.sessoes[usuario.sala], avisos, "desconexao" if saiu else "tempo")
                else:
                    self.remover(usuario)
                    self.avisar(avisos, usuario, "fim", {"motivo": "fila_expirada"})
        for sessao in list(self.sessoes.values()):
            if sessao.chamada and not sessao.chamada["aceita"] and sessao.chamada["prazo"] <= agora:
                self.encerrar_chamada(sessao, avisos)
        self.concluir_ia(avisos)
        for token, prazo in list(self.avaliacoes.items()):
            if prazo <= agora:
                self.avaliacoes.pop(token)

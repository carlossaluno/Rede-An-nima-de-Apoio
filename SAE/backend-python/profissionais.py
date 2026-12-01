"""Cadastro separado do chat; aprovação exclusivamente por revisor institucional local."""
import argparse
import getpass
import hashlib
import hmac
import os
import re
import sqlite3
from pathlib import Path
from secrets import token_hex
from security import exigir

class Profissionais:
    def __init__(self, caminho=None):
        self.caminho = caminho or os.getenv('ELO_PROF_DB') or str(Path(__file__).resolve().parent.parent / 'privado' / 'profissionais.sqlite')

    def conectar(self):
        if self.caminho != ':memory:':
            Path(self.caminho).parent.mkdir(mode=0o700, parents=True, exist_ok=True)
        db = sqlite3.connect(self.caminho)
        if self.caminho != ":memory:" and os.name != "nt":
            os.chmod(self.caminho, 0o600)
        db.row_factory = sqlite3.Row
        db.execute('CREATE TABLE IF NOT EXISTS profissionais (crp TEXT PRIMARY KEY, nome TEXT NOT NULL, email TEXT NOT NULL, salt TEXT NOT NULL, senha TEXT NOT NULL, status TEXT NOT NULL DEFAULT "pendente")')
        return db

    @staticmethod
    def hash(senha, salt):
        return hashlib.scrypt(senha.encode(), salt=bytes.fromhex(salt), n=16384, r=8, p=1).hex()

    def cadastrar(self, dados):
        exigir(dados.get("consentiu") is True, "dados", "Autorize a análise dos dados profissionais.")
        crp, nome, email, senha = (dados.get(k) for k in ('crp','nome','email','senha'))
        exigir(isinstance(crp,str) and re.fullmatch(r'\d{2}/\d{3,7}',crp), 'dados','Informe o CRP no formato 00/00000.')
        exigir(isinstance(nome,str) and 5<=len(nome.strip())<=120 and isinstance(email,str) and len(email)<=160 and re.fullmatch(r'[^\s@]+@[^\s@]+\.[^\s@]+',email), 'dados','Informe nome profissional e e-mail válidos.')
        exigir(isinstance(senha,str) and 12<=len(senha)<=128, 'dados','Use uma senha de 12 a 128 caracteres.')
        salt=token_hex(16)
        try:
            with self.conectar() as db:
                db.execute('INSERT INTO profissionais(crp,nome,email,salt,senha) VALUES(?,?,?,?,?)',(crp,nome.strip(),email.strip(),salt,self.hash(senha,salt)))
        except sqlite3.IntegrityError:
            exigir(False,'dados','Não foi possível cadastrar. Se já enviou a solicitação, aguarde a revisão.')
        return {'status':'pendente'}

    def autenticar(self,dados):
        crp,senha=dados.get('crp'),dados.get('senha')
        exigir(isinstance(crp,str) and len(crp)<=12 and isinstance(senha,str) and 12<=len(senha)<=128,'acesso','Credenciais inválidas.')
        with self.conectar() as db:
            row=db.execute('SELECT * FROM profissionais WHERE crp=?',(crp,)).fetchone()
        salt=row['salt'] if row else '0'*32
        digest=self.hash(senha,salt)
        exigir(row is not None and hmac.compare_digest(digest,row['senha']),'acesso','Credenciais inválidas.')
        exigir(row['status']=='aprovado','acesso','Cadastro ainda não aprovado ou acesso revogado.')
        return {'crp':row['crp'],'nome':row['nome']}

    def ativo(self,crp):
        with self.conectar() as db:
            row=db.execute('SELECT status FROM profissionais WHERE crp=?',(crp,)).fetchone()
        return bool(row and row['status']=='aprovado')

    def revisao_remota(self, dados):
        acao = dados.get('acao')
        if acao == 'listar':
            with self.conectar() as db:
                rows = db.execute('SELECT crp,nome,email,status FROM profissionais ORDER BY crp LIMIT 200').fetchall()
            return {'profissionais': [dict(r) for r in rows]}
        crp = dados.get('crp')
        exigir(isinstance(crp, str) and re.fullmatch(r'\d{2}/\d{3,7}', crp), 'dados', 'CRP inválido.')
        estados = {'aprovar':'aprovado','rejeitar':'rejeitado','revogar':'revogado'}
        exigir(isinstance(acao, str) and acao in estados, 'dados', 'Ação inválida.')
        exigir(acao != 'aprovar' or dados.get('verificado') is True, 'dados', 'Confirme a verificação institucional.')
        exigir(self.revisar(crp, estados[acao]), 'dados', 'CRP não encontrado.')
        return {'status': estados[acao]}

    def revisar(self,crp,status):
        if status not in ('aprovado','rejeitado','revogado'): raise ValueError('Status inválido')
        with self.conectar() as db:
            return db.execute('UPDATE profissionais SET status=? WHERE crp=?',(status,crp)).rowcount==1

if __name__=='__main__':
    parser=argparse.ArgumentParser(description='Revisão local, apenas para equipe institucional autorizada.')
    parser.add_argument('acao',choices=['listar','aprovar','rejeitar','revogar']); parser.add_argument('crp',nargs='?'); args=parser.parse_args(); p=Profissionais()
    if args.acao=='listar':
        with p.conectar() as db:
            for r in db.execute('SELECT crp,nome,email,status FROM profissionais'): print(' | '.join(r))
    else:
        if not args.crp: parser.error('Informe CRP.')
        if args.acao=='aprovar':
            print('Confira inscrição ativa e nome no cadastro oficial https://cadastro.cfp.org.br/ e confirme identidade por canal institucional independente. Não confie apenas no número informado.')
            if input('Confirme somente após as duas verificações (VERIFICADO): ')!='VERIFICADO': raise SystemExit('Cancelado.')
        print('Atualizado.' if p.revisar(args.crp,{'aprovar':'aprovado','rejeitar':'rejeitado','revogar':'revogado'}[args.acao]) else 'CRP não encontrado.')

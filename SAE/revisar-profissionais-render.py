"""Revisão institucional opcional. Execute localmente; não coloque o token no GitHub."""
import argparse
import getpass
import json
import re
from urllib.request import Request, build_opener, HTTPRedirectHandler
from urllib.error import HTTPError, URLError

class SemRedirecionamento(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None

p = argparse.ArgumentParser(description=__doc__)
p.add_argument('url', help='URL HTTPS exata fornecida pelo Render')
p.add_argument('acao', choices=['listar','aprovar','rejeitar','revogar'])
p.add_argument('crp', nargs='?')
a = p.parse_args()
url = a.url.rstrip('/')
if not re.fullmatch(r'https://[a-z0-9-]+\.onrender\.com', url):
    p.error('Informe o endereço HTTPS onrender.com do SAE.')
dados = {'acao': a.acao}
if a.acao != 'listar':
    if not a.crp or not re.fullmatch(r'\d{2}/\d{3,7}', a.crp):
        p.error('Informe o CRP no formato 00/00000.')
    dados['crp'] = a.crp
if a.acao == 'aprovar':
    print('Confira inscrição ativa no https://cadastro.cfp.org.br/ e confirme identidade por canal institucional independente. Para o hackathon, use exclusivamente dados fictícios em demonstração controlada; não declare registro real verificado sem conferência.')
    if input('Confirme a verificação institucional (VERIFICADO): ') != 'VERIFICADO':
        raise SystemExit('Cancelado.')
    dados['verificado'] = True
chave = getpass.getpass('Token de revisão do Render: ')
req = Request(url + '/revisao-profissional', data=json.dumps(dados).encode(), headers={'Authorization': 'Bearer ' + chave, 'Content-Type':'application/json'}, method='POST')
try:
    with build_opener(SemRedirecionamento()).open(req, timeout=120) as resp:
        resultado = json.load(resp)
        for item in resultado.get('profissionais', []):
            print(' | '.join(str(item[k]) for k in ('crp','nome','email','status')))
        if a.acao != 'listar': print('Status:', resultado.get('status'))
        elif not resultado.get('profissionais'): print('Nenhum cadastro encontrado.')
except (HTTPError, URLError, TimeoutError) as erro:
    raise SystemExit('Falha de revisão: ' + str(erro))

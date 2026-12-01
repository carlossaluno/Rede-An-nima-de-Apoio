from sessions import GerenciadorDeSessoes
from profissionais import Profissionais


def test_profissional_separado_e_revogacao(tmp_path):
    p=Profissionais(str(tmp_path/'prof.sqlite')); n=GerenciadorDeSessoes(profissionais=p)
    dados=dict(consentiu=True,crp='00/12345',nome='Pessoa Ficticia',email='teste@example.test',senha='senha-ficticia-123')
    assert n.executar('prof_cadastrar',dados)['ok']
    login=dict(dados,papel='profissional',modo='profissional',aceitou=True)
    assert not n.executar('entrar',login)['ok']
    a=n.executar('entrar',dict(papel='estudante',modo='profissional',aceitou=True))
    assert n.executar('entrar',dict(papel='ouvinte',aceitou=True))['estado']['tipo']=='fila'
    assert p.revisar(dados['crp'],'aprovado')
    b=n.executar('entrar',login); assert b['ok'] and b['estado']['tipo']=='chat'
    sala=b['estado']['sala']; assert n.executar('estado',dict(token=a['token']))['estado']['profissional']
    assert not n.executar('chamada_pedir',dict(token=a['token'],sala=sala,tipo='video',consentiu=True))['ok']
    assert p.revisar(dados['crp'],'revogado'); n.executar('expirar',{})
    assert sala not in n.sessoes and not n.banco.historico(sala)


def test_chamadas_consentimento_e_isolamento():
    n=GerenciadorDeSessoes(chamadas=True);a=n.executar('entrar',dict(papel='estudante',aceitou=True));b=n.executar('entrar',dict(papel='ouvinte',aceitou=True));sala=b['estado']['sala']
    def chamar(acao,t=a['token'],**d):return n.executar(acao,dict(token=t,sala=sala,**d))
    assert not chamar('chamada_pedir',tipo='voz')['ok']
    r=chamar('chamada_pedir',tipo='voz',consentiu=True);id=r['id'];assert any(x['evento']=='chamada_convite' for x in r['avisos'])
    assert not chamar('chamada_sinal',id=id,sinal={'type':'offer','sdp':'x'})['ok']
    assert not chamar('chamada_aceitar',id=id,consentiu=True)['ok']
    assert chamar('chamada_aceitar',t=b['token'],id=id,consentiu=True)['ok']
    r=chamar('chamada_sinal',id=id,sinal={'type':'offer','sdp':'x'});assert r['ok'] and r['avisos'][0]['token']==b['token']
    assert not chamar('chamada_sinal',id='errado',sinal={'type':'offer','sdp':'x'})['ok']
    assert chamar('chamada_fim',id=id)['ok'] and n.sessoes[sala].chamada is None


def test_ice_so_apos_consentimento_e_uma_emissao_por_participante():
    n=GerenciadorDeSessoes(chamadas=True)
    a=n.executar('entrar',dict(papel='estudante',aceitou=True)); b=n.executar('entrar',dict(papel='ouvinte',aceitou=True))
    sala=b['estado']['sala']; c=n.executar('entrar',dict(papel='estudante',aceitou=True))
    def op(acao,u=a,**d): return n.executar(acao,dict(token=u['token'],sala=sala,**d))
    id=op('chamada_pedir',tipo='video',consentiu=True)['id']
    assert not op('chamada_ice',id=id)['ok']
    assert not op('chamada_ice',c,id=id)['ok']
    assert op('chamada_aceitar',b,id=id,consentiu=True)['ok']
    assert op('chamada_ice',id=id)['ok']
    assert not op('chamada_ice',id=id)['ok']
    assert op('chamada_ice',b,id=id)['ok']
    assert op('chamada_verificar',id=id)['ok']
    assert op('chamada_fim',id=id)['ok']
    assert not op('chamada_verificar',id=id)['ok']

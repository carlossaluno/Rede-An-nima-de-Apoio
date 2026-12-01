# Atualização: análise emocional privada

O chat com IA foi desativado nesta versão. As instruções antigas sobre conversar com a IA ou instalar Ollama não se aplicam mais. Veja [o novo protocolo](SEGURANCA_EMOCIONAL.md).

# SAE — Sistema de Ajuda Estudantil | Publicação no Render

Desenvolvido por Guilherme Marques Carneiro e Carlos Eduardo Cruz da Costa.

## Antes de publicar
Este é um protótipo de Hackathon, não um serviço clínico pronto para estudantes reais. Use dados fictícios e demonstração supervisionada. Não compartilhe o endereço indiscriminadamente. Não coloque tokens, cadastros, conversas, arquivos `.env` ou bancos SQLite no GitHub.

## 1. GitHub
1. Extraia o ZIP. Abra a pasta `SAE` (onde estão `Dockerfile`, `render.yaml`, `frontend`, `backend-node` e `backend-python`).
2. Entre em https://github.com/new e crie um repositório privado `SAE`. Pode deixar sem README, pois o projeto já tem um.
3. No repositório, escolha **uploading an existing file** ou **Add file > Upload files**. Arraste o conteúdo da pasta SAE, não o ZIP nem a pasta SAE inteira. Inclua os arquivos e pastas, especialmente o Dockerfile, package.json, package-lock.json, render.yaml e os três diretórios do código. Faça commit.
4. Alternativa com Git instalado: na pasta SAE, `git init`, `git add .`, `git commit -m "Publicacao SAE"`, `git branch -M main`, `git remote add origin https://github.com/SEU-USUARIO/SAE.git`, `git push -u origin main`. Substitua o usuário; nunca envie segredos.

## 2. Render (escolha uma das opções)
### Blueprint automático
Entre em https://dashboard.render.com/ e autorize a conexão com seu GitHub. Selecione **New > Blueprint**, escolha o repositório SAE, confira o plano Free e confirme a criação. O arquivo render.yaml configura o serviço Docker e a rota de saúde. Abra o link onrender.com atribuído pelo Render quando o deploy indicar Live.

### Web Service manual
Selecione **New > Web Service** e conecte o repositório SAE. Configure Name = sae-estudantil (ou outro nome disponível), Language/Runtime = Docker, Branch = main, Root Directory vazio, Dockerfile Path = ./Dockerfile, Instance Type = Free. Não preencha comando de build/start: o Dockerfile já define isso. Nas variáveis de ambiente configure ELO_CHAMADAS=0, ELO_CHAMADAS_PUBLICAS=0, ELO_IA_MODELO vazio (ou não configure: o fallback local funciona), ELO_PROF_DB=/app/privado/profissionais.sqlite. Em Advanced, Health Check Path = /saude. Clique Deploy Web Service. Não configure HOST, PORT, PUBLIC_ORIGIN, PROXY_LOOPBACK ou CLOUDFLARE_TUNNEL: o modo Render utiliza RENDER_EXTERNAL_URL e PORT automaticamente.

## 3. Teste
Abra o link do Render e /saude (deve retornar {"ok":true}). Abra o site em dois dispositivos ou janelas independentes e selecione Buscar apoio e Oferecer apoio. Teste mensagens, moderação, encerramento e IA. Não precisa executar o servidor nem o Cloudflare Tunnel no PC. O Render usa HTTPS/WSS, e a API Python fica restrita ao loopback do contêiner. Mantenha uma única instância, pois as filas são locais e temporárias.

## 4. Limitações e extras
- O plano Free tem 512 MB de RAM e dorme após 15 minutos sem tráfego; pode demorar para despertar. Reinícios apagam os cadastros profissionais locais e as sessões. Não é adequado à operação real. Para cadastros persistentes, use um serviço pago com disco persistente em /app/privado e controle institucional de dados.
- O chat automático por regras funciona sem Ollama. O código da IA generativa foi preservado; para executar Qwen, será necessária uma implantação separada com memória suficiente e integração segura (o código atual só consulta Ollama no próprio host). Não há envio de conversas a API de IA externa nesta versão. A IA não substitui profissionais.
- Para chamadas, configure no painel Environment ELO_CHAMADAS=1, ELO_CHAMADAS_PUBLICAS=1, CF_TURN_KEY_ID e CF_TURN_API_TOKEN (Realtime TURN da Cloudflare). Nunca envie as chaves para o GitHub. Sem credenciais, as chamadas ficam desativadas. O TURN pode gerar custos e chamadas reais precisam ser testadas. Voz/vídeo podem identificar participantes; limite à demonstração supervisionada. Veja PUBLICACAO.md para obtenção das chaves; não é necessário um túnel para usar o Render.
- A área profissional exige análise humana de identidade e inscrição ativa. No plano pago, pode-se usar o comando de revisão local descrito no README. No plano gratuito, existe uma opção remota protegida, abaixo. Não trate um número de CRP como validação automática.

## 5. Revisão profissional remota opcional
A rota de revisão está desabilitada por padrão. Para um responsável autorizado, gere um token forte no seu PC com `python -c "import secrets; print(secrets.token_urlsafe(48))"`. Em Render > serviço > Environment, crie ELO_REVISAO_TOKEN com o valor gerado, salve e redeploy. Não compartilhe o token. No CMD local, abra a pasta do projeto e execute:

`python revisar-profissionais-render.py https://SEU-SAE.onrender.com listar`

O programa pede o token sem exibi-lo. Para aprovação, rejeição ou revogação, substitua listar por `aprovar 00/12345`, `rejeitar 00/12345` ou `revogar 00/12345` (exemplos fictícios). A aprovação exige confirmação explícita da conferência institucional; verifique o registro em https://cadastro.cfp.org.br/ e a identidade por canal independente. A rota não dá acesso ao conteúdo de conversas ou a senhas. Apague a variável para desativá-la; rotacione o token se houver suspeita de exposição. Não envie dados pessoais reais no protótipo.

## 6. Se houver erro
Abra Logs ou Events/Deploys do serviço e copie a mensagem (sem tokens). Confira se Docker foi selecionado, se o Dockerfile está na raiz e se o serviço ficou Live. 421 indica host diferente do onrender.com atribuído; use o link do próprio Render. Não configure domínio personalizado nesta versão sem adaptar a lista de origens. 502 indica que o processo ainda não iniciou ou falhou; verifique Logs. Se o site dormiu, abra novamente.

## Validação técnica
43 testes Python, 6 testes Node (integração local, publicação Cloudflare simulada e TURN) e 1 teste Render simulado passaram no ambiente de desenvolvimento. O teste Render simula HTTPS/host público e verifica pareamento, troca de mensagens e revisão profissional autenticada. O contêiner Docker e o deploy real não foram executados neste ambiente; não foi usado acesso à sua conta Render. Testes reais de mídia e Ollama continuam pendentes.

Documentação oficial: https://render.com/docs/web-services | https://render.com/docs/docker | https://render.com/docs/free | https://render.com/docs/websocket

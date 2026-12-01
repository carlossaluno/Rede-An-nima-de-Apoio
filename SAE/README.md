# Atualização: análise emocional privada

O chat com IA foi desativado nesta versão. As instruções antigas sobre conversar com a IA ou instalar Ollama não se aplicam mais. Veja [o novo protocolo](SEGURANCA_EMOCIONAL.md).

# SAE — Sistema de Ajuda Estudantil

**Desenvolvido por Guilherme Marques Carneiro e Carlos Eduardo Cruz da Costa.**

**Você não precisa enfrentar tudo sozinho.**

Rede anônima de acolhimento emocional entre estudantes, desenvolvida para o Hackathon de Programação do 3º ano do Ensino Médio, com foco no IFPI Campus Piripiri. Estudantes podem conversar com colegas que se disponibilizam para ouvir. O projeto não substitui profissionais de saúde nem serviços de emergência.

## O que dá para fazer

- Buscar apoio ou atuar como ouvinte, com apelido temporário e aceite dos combinados. O ouvinte recebe um guia com exemplos de escuta acolhedora.
- Aguardar em uma das duas filas com posição aproximada e cancelamento, ou conversar em uma sala privada, com indicação de presença e digitação.
- Receber em particular uma orientação de cuidado quando o filtro identifica possíveis sinais de risco. O filtro analisa esse sinal independentemente de bloquear a mensagem. Ofensas, ameaças e compartilhamento evidente de dados pessoais podem ser bloqueados.
- Encerrar a conversa ou denunciar seu motivo de forma agregada e encerrar. As mensagens e os tokens de participação são apagados. Cada participante conectado pode responder opcionalmente a uma pergunta e dar uma nota de 1 a 5.
- Consultar canais de apoio e o Espaço de Bem-Estar, incluindo um exercício de respiração que pode ser iniciado, pausado, retomado e encerrado.
- Usar o sistema com teclado, em tela pequena e com tema claro ou escuro. A preferência de tema é a única informação gravada pelo aplicativo no armazenamento local.

## Novo: conversar com a IA local

A página inicial agora tem três opções: **Buscar apoio**, **Oferecer apoio** e **Conversar com IA**. As duas primeiras mantêm o pareamento humano original. A terceira cria imediatamente uma sala independente, com identificação explícita de assistente virtual, saudação e histórico temporário. Basta uma aba. Moderação, alerta CVV, denúncia, encerramento, avaliação e responsividade continuam disponíveis.

### Modo automático sem instalar IA

Inicie normalmente o `start.bat` (Windows), `sh start.sh` (Linux) ou `npm start`. Abra `http://localhost:3000` e clique em **Conversar com IA**. Sem o Ollama ou sem modelo disponível, o Python responde por regras locais de acolhimento, sinalizadas com `[Modo automático local]`. Esse modo não é um modelo de linguagem generativo. Pode ser forçado criando `.env` com `ELO_IA_MODELO=`.

### Modo generativo local (Ollama)

1. Instale o Ollama para o seu sistema em https://ollama.com/download. O modelo não acompanha o ZIP.
2. Configure o serviço Ollama para desativar recursos de nuvem (`OLLAMA_NO_CLOUD=1`) e mantenha seu endereço em `127.0.0.1:11434`. Reinicie o serviço após configurar.
3. No terminal, execute `ollama pull qwen3:4b-instruct` para baixar o modelo uma única vez. É necessário acesso à internet nessa etapa e espaço em disco.
4. Mantenha o Ollama em execução; se necessário, abra outro terminal e execute `ollama serve`. No Windows, o aplicativo Ollama normalmente já inicia o serviço.
5. Inicie o SAE normalmente. Por padrão, ele tenta usar `qwen3:4b-instruct`. Opcionalmente configure `ELO_IA_MODELO=qwen3:8b` ou `gemma3:4b` no `.env` após baixar o modelo correspondente.

Não é necessário token de API ou serviço pago. Após o download, a geração local não necessita de internet. O Python chama somente o endereço de loopback, sem proxy nem redirecionamentos, e limita a geração concorrente. A ausência do modelo, falhas e respostas rejeitadas pelo filtro acionam o modo por regras. Uma resposta pode demorar conforme o computador.

**Privacidade e segurança:** as últimas 24 mensagens podem ser encaminhadas ao processo Ollama local para compor o contexto; o SAE não grava conversas no disco. O fechamento elimina imediatamente o histórico do SQLite e descarta respostas pendentes. Uma requisição já em execução no Ollama pode continuar temporariamente até finalizar/falhar; não é possível garantir apagamento imediato de sua memória interna ou de registros de software externo. Não habilite logs de depuração que incluam mensagens. O filtro e o modelo podem cometer erros; este protótipo não foi validado clinicamente e não deve ser disponibilizado a estudantes reais sem revisão de segurança e supervisão institucional. O assistente não substitui pessoas, profissionais ou atendimento de urgência.

**Validação:** os testes automatizados do Python e de integração Node/Flask incluem o modo por regras, isolamento de salas, alerta de risco e exclusão. O acesso HTTP ao modelo foi testado com resposta simulada, não com um modelo Ollama executado neste ambiente.

## Arquitetura

| Camada | Tecnologia e responsabilidade |
| --- | --- |
| Navegador | HTML5, CSS3, JavaScript e ícones Lucide servidos localmente. Um documento compartilha o cabeçalho e os modais entre as sete rotas. Fila, chat e avaliação usam navegação interna para manter os tokens apenas na memória da aba. |
| Servidor web | Node.js, Express e Socket.IO servem a interface, controlam o acesso à conexão e encaminham operações. |
| Núcleo | Python, Flask e Waitress. O núcleo valida as operações, cria usuários e salas, mantém as duas filas, controla reconexões e modera cada mensagem. |
| Armazenamento | Uma instância de SQLite em memória guarda salas, mensagens e contadores agregados. Tokens, filas e credenciais avulsas de avaliação ficam em estruturas temporárias do Python. |
| Testes | Pytest para o núcleo, Node Test Runner para a integração e Playwright para o navegador. |

Fluxo de uma mensagem:

1. A aba envia texto ao Node.js pelo Socket.IO. A conexão é associada ao token do participante no servidor.
2. O Node encaminha a ação ao Flask pela interface de loopback, com uma credencial aleatória compartilhada apenas entre os processos.
3. O Python verifica a sessão e a sala, limita a frequência, aplica a moderação e, se aceitar o texto, grava a mensagem no SQLite.
4. O Node entrega o texto aos participantes autorizados. O navegador insere texto literal no DOM. O resultado da avaliação de risco só aciona um aviso na aba do remetente.

As rotas são `/`, `/fila`, `/chat`, `/sobre`, `/bem-estar` e `/avaliacao` e `/profissionais`. O chat e a fila dependem do contexto da aba. Uma visita direta sem sessão retorna ao início.

## Instalação e execução

Pré-requisitos de desenvolvimento: Node.js 22+ com npm, Python 3.10+ com pip e venv, e um navegador moderno. A primeira instalação baixa dependências. A aplicação local pode funcionar sem internet depois disso, exceto ao abrir sites externos de ajuda.

### Windows (PowerShell)

Na pasta do projeto, execute:

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend-python/requirements.txt
npm.cmd ci
.\start.bat
```

O `start.bat` também reconhece uma distribuição portátil do Node em `.tools\node-*-win-*`. Se o Node estiver apenas nessa pasta, adicione-a ao PATH do terminal antes de usar o npm. O iniciador usa automaticamente o Python do ambiente virtual na raiz.

```powershell
$eloNode = (Get-ChildItem .tools -Directory -Filter 'node-*-win-*' | Select-Object -First 1).FullName
$env:Path = "$eloNode;$env:Path"
```

### Linux

```sh
python3 -m venv .venv
.venv/bin/python -m pip install -r backend-python/requirements.txt
npm ci
sh start.sh
```

Em ambos os sistemas, `npm start` também inicia o Node e o Python. Abra [SAE em localhost](http://127.0.0.1:3000). Use **Ctrl+C** no terminal para parar. Se a porta estiver em uso, defina outra em `.env`, com base em `.env.example`, e acesse o endereço impresso no terminal.

### Demonstração com duas sessões

1. Abra a página em dois perfis separados, em navegadores diferentes ou em uma janela normal e outra privativa. Duas abas do mesmo perfil compartilham o bloqueio de participação em navegadores com Web Locks.
2. Na primeira sessão, escolha **Buscar apoio**, leia e aceite os combinados. Veja a posição na fila.
3. Na segunda sessão, escolha **Oferecer apoio**, leia o guia de ouvintes e aceite os combinados. As duas sessões entram no chat.
4. Envie mensagens fictícias nos dois sentidos. Confira o indicador de digitação e o histórico temporário.
5. Use **Encerrar** ou **Denunciar e encerrar**. Confira a avaliação opcional e veja que a conversa já não pode ser retomada.

O [roteiro de apresentação](APRESENTACAO.md) inclui a demonstração da moderação e da exclusão.

## Testes automatizados

| O que testar | Comando |
| --- | --- |
| Núcleo Python no Windows | `.\.venv\Scripts\python.exe -m pytest -q` |
| Núcleo Python no Linux | `.venv/bin/python -m pytest -q` |
| Integração Node.js, Flask e Socket.IO | `npm run test:integracao` |
| Instalar o Chromium do Playwright para testes | `npx playwright install chromium` |
| Jornada de duas sessões e responsividade no navegador | `npm run test:navegador` |

No PowerShell, use `npm.cmd` e `npx.cmd` se a política de execução bloquear wrappers `.ps1`. Você pode definir `ELO_CHROME` com o caminho de um Chrome já instalado. Os testes de integração e navegador iniciam o próprio servidor em porta livre. Os testes do navegador percorrem as seis rotas em 320, 375, 480, 768, 1024, 1440 e 1920 px e simulam um viewport de altura reduzida para conferir o campo de envio.

## Privacidade e segurança

- O sistema gera IDs UUID v4 com o Python e usa credenciais aleatórias de 256 bits para reconexão. O apelido exibido é curto e temporário. A autorização de sala usa o token completo e a associação do usuário à sala, além da associação do Socket.IO. A aplicação não oferece rota pública de histórico.
- Para mantê-lo funcional em rede instável, o chat permite retomar a conexão na mesma aba por 20 segundos contados da detecção da queda pelo servidor. Recarregar ou fechar a aba elimina a credencial local. O servidor então remove a fila ou encerra a sala depois do prazo. Fila e chat também expiram automaticamente em 10 e 60 minutos, respectivamente.
- Encerrar remove sessões e mensagens com exclusão em cascata no SQLite e libera o Socket.IO. No navegador são removidos balões, rascunho e referências à conversa. As credenciais descartáveis de avaliação duram até 15 minutos e não contêm o identificador de sala ou de participante. Os contadores são voláteis, sem texto nem vínculo com uma conversa. Uma denúncia incrementa um contador por motivo e encerra o atendimento, sem revisão humana.
- Limites de conexão, tentativas, eventos, requisições e mensagens reduzem abuso e pressão sobre o servidor. A aplicação não escreve IPs em logs. A limitação de tráfego consulta temporariamente o endereço na memória. Cada mensagem tem até 500 caracteres e há até 500 mensagens por conversa. O núcleo aceita apenas texto e usa consultas SQL parametrizadas. O navegador usa `textContent` nas mensagens e carrega scripts locais sob uma política de segurança de conteúdo.
- O Flask escuta apenas em `127.0.0.1`, em porta privada escolhida ao iniciar. A origem e o host do Socket.IO são verificados, sem CORS aberto. O padrão é HTTP restrito a loopback para desenvolvimento.

### HTTPS e WSS

Configure `PUBLIC_ORIGIN` com a origem HTTPS exata, sem caminho nem barra final. Defina `TLS_CERT` e `TLS_KEY` com caminhos para o certificado e a chave, e ajuste `HOST` e `PORT`. O Node entrega HTTPS e o Socket.IO usa WSS quando faz upgrade para WebSocket.

Como alternativa operacional, mantenha o Node em loopback, configure `PUBLIC_ORIGIN` e `PROXY_LOOPBACK=1` e termine o TLS no proxy local. Configure o proxy para preservar o host público, sobrescrever o endereço encaminhado com o IP real, permitir upgrade de WebSocket e manter o acesso direto ao Node fora da rede pública. Desative logs de conteúdo e de IP no proxy se a mesma política de retenção for necessária. Não compartilhe `.env` ou chaves privadas.

### Referências dos canais de ajuda

[Canais do CVV](https://www.cvv.org.br/) · [SAMU 192 no Ministério da Saúde](https://www.gov.br/saude/pt-br/composicao/saes/samu-192/samu-192)

### Limites do protótipo

O servidor processa texto legível e o destinatário pode copiá-lo. A aplicação oferece anonimato entre participantes, sem verificação de matrícula, sem anonimato absoluto e sem criptografia de ponta a ponta. O bloqueio de múltiplas abas usa Web Locks quando disponível. Perfis ou dispositivos separados não são identificados como a mesma pessoa. O filtro em português é baseado em palavras-chave e pode ter falsos positivos e falsos negativos. Não faz diagnóstico, não aciona atendimento e não substitui moderação humana. A edição é de demonstração escolar, com uma única instância do núcleo. Reiniciar o servidor apaga o estado e os contadores em memória.

A foto ilustrativa da página inicial foi gerada com o ImageGen integrado e está em [acolhimento.jpg](frontend/assets/images/acolhimento.jpg).

<details>
<summary>Prompt da imagem</summary>

Wide horizontal 3:2 editorial photograph for a Brazilian student peer-support platform. Two Brazilian high-school-age friends seen only from behind, sitting side by side slightly right of center on a low pale concrete campus wall in a green shaded courtyard. One with dark curly hair and sage green overshirt, other with straight dark hair and a cream sweater. Quiet candid moment, no posed gestures, soft sun through leafy trees, gently muted forest green and lavender tones, refined magazine photography, natural textures. No text, marks, logos or visible faces.

</details>


## Versão 2 — reformulação visual, profissionais e chamadas

A interface usa uma composição editorial inspirada em [7 Cups](https://www.7cups.com/) e [Togetherall](https://togetherall.com/en-us/): quatro opções de acolhimento, menos texto inicial e informações adicionais recolhidas em uma seção expansível. A avaliação conserva a escala de 1 a 5 e usa estrelas SVG preenchidas, números e foco por teclado. Nenhum conteúdo de ajuda foi removido.

O assistente tenta executar `qwen3:4b-instruct` (download de aproximadamente 2,5 GB), usa até 24 mensagens da conversa, contexto de 8192 tokens e mantém o modelo carregado por 10 minutos. O modelo e a qualidade das respostas não foram testados com Ollama real neste ambiente. O modo por regras continua disponível, com rótulo explícito; não é uma IA generativa. A melhoria de naturalidade depende da geração e do hardware. A aplicação não é validada clinicamente.

### Chamadas de voz e vídeo (local e pela internet)

Execute `start-demo.bat` ou `sh start-demo.sh` para chamadas locais. Para acesso pela internet, siga o guia [PUBLICACAO.md](PUBLICACAO.md). O Cloudflare Tunnel encaminha HTTP e WebSockets ao Node, enquanto o Cloudflare Realtime TURN retransmite áudio e vídeo entre redes. As chamadas externas exigem opt-in explícito e chaves TURN configuradas apenas no backend. Sem elas, o chat de texto continua disponível.

As chamadas entre colegas exigem consentimento de ambos; a câmera e o microfone só são solicitados depois do aceite. Cada participante recebe credenciais ICE temporárias próprias, emitidas após a autorização do Python. A política WebRTC externa é `relay`, evitando a conexão direta entre navegadores normais. A aplicação não grava mídia. A voz e a imagem podem identificar participantes, o serviço TURN conhece metadados de rede, e o filtro de texto não analisa chamadas. Não disponibilize chamadas a estudantes reais sem revisão específica, supervisão institucional e controles de acesso; use apenas dados fictícios e participantes convidados na demonstração.

### Validação profissional

Use apenas dados fictícios na demonstração. O profissional preenche nome, CRP, e-mail e senha. O cadastro fica pendente até revisão por responsável institucional. Dados profissionais ficam em SQLite separado (`privado/profissionais.sqlite`, ou `ELO_PROF_DB`), não no banco temporário de conversas. A senha é armazenada como hash scrypt com salt aleatório. Não são exigidos uploads de documentos, CPF ou fotos. O cadastro profissional permanece após reiniciar; estudantes continuam sem cadastro. O arquivo privado não deve ser compartilhado. Para remover cadastros fictícios, pare o servidor e exclua o arquivo privado; não use essa rotina como política de retenção de um serviço real.

No terminal da pasta do projeto, usando o ambiente virtual (Windows):

```powershell
.\.venv\Scripts\python.exe backend-python/profissionais.py listar
.\.venv\Scripts\python.exe backend-python/profissionais.py aprovar 00/12345
.\.venv\Scripts\python.exe backend-python/profissionais.py revogar 00/12345
```

No Linux, substitua o executável por `.venv/bin/python`. O comando `rejeitar` também está disponível. O responsável deve consultar o [cadastro oficial do CFP](https://cadastro.cfp.org.br/) e confirmar a identidade por um canal institucional independente; a CLI exige confirmação explícita. O valor `00/12345` é apenas um exemplo fictício, não um registro verificado. O sistema não consulta automaticamente o conselho, não verifica e-mail automaticamente e não garante a identidade por si só. Proteja o acesso ao computador e ao banco. O profissional aprovado entra na fila exclusiva, com nome e CRP visíveis ao estudante. A revogação encerra a sessão e apaga as mensagens.

Este fluxo é um protótipo de encaminhamento e orientação, não de psicoterapia. Para uso real, seriam necessários governança LGPD, revisão de segurança, consentimentos adequados, confirmação robusta de identidade, supervisão institucional e conformidade com as obrigações de registro profissional. Consulte a [orientação do CRP sobre atendimento online](https://site.crpsc.org.br/perguntas-frequentes/atendimento-online/). O descarte de mensagens não substitui registros profissionais obrigatórios.

### Histórico da verificação da versão 2.0

- 42 testes Python aprovados, inclusive as duas novas verificações de cadastro/pareamento/revogação e autorização de chamadas.
- 2 testes Node/Flask aprovados na integração de fila, chat humano, IA por regras, reconexão e encerramento.
- Testes de navegador e mídia incluídos. O Chromium deste ambiente bloqueou acesso ao servidor local por política administrativa (`ERR_BLOCKED_BY_ADMINISTRATOR`), portanto não foi possível concluir validação visual, responsividade real ou transmissão de áudio/vídeo.
- A IA generativa real não foi executada; integração de resposta simulada e contingência foram testadas.

Para verificar as chamadas no seu computador: `node --test tests/chamadas.test.js` depois de instalar o Chromium do Playwright. Para verificar o layout e as jornadas: `npm run test:navegador`.

## Versão 2.1 — Cloudflare

Consulte [PUBLICACAO.md](PUBLICACAO.md) para configuração do túnel e do serviço TURN. Os testes `npm run test:publicacao` simulam o proxy HTTPS, os cabeçalhos e a API TURN, incluindo bloqueio sem credenciais e isolamento entre sessões. Não equivalem a uma chamada real pela internet.

## Publicação no Render

Para hospedar sem deixar o PC ligado, consulte [RENDER.md](RENDER.md). O Dockerfile e o render.yaml automatizam o serviço. Para publicação Cloudflare local, consulte PUBLICACAO.md e copie `.env.local-cloudflare.example` para `.env` se necessário.

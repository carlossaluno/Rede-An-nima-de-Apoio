# SAE — Sistema de Ajuda Estudantil 2.1 — publicação pelo Cloudflare

**Desenvolvido por Guilherme Marques Carneiro e Carlos Eduardo Cruz da Costa.**

## Entenda a arquitetura

Os usuários acessam o mesmo endereço HTTPS. O Cloudflare Tunnel encaminha a página, as requisições e o WebSocket Socket.IO para o Node.js em `127.0.0.1:3000`. O Node inicia o Python/Flask em uma porta interna aleatória. As mensagens, filas e sessões ficam no servidor; use somente uma instância do SAE. O Ollama, quando instalado, continua rodando localmente no servidor.

A mídia WebRTC usa um serviço separado, Cloudflare Realtime TURN. O túnel **não** é o servidor TURN. O navegador recebe apenas credenciais temporárias, depois do aceite dos dois participantes. O modo externo usa `iceTransportPolicy: relay` para evitar tráfego direto entre os navegadores. O chat de texto não depende de TURN. Não use Cloudflare Pages como hospedagem única: não executa os dois servidores do projeto como estão.

## 1. Instale as dependências

Extraia o ZIP. No Windows execute `instalar.bat`. No Linux siga `README.md`. Requer Node 22+, Python 3.10+ e um navegador moderno. Se desejar IA generativa, instale Ollama e baixe o modelo conforme README.

Instale também o `cloudflared`: https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/downloads/

## 2. Configure o túnel

### Demonstração temporária

Abra um terminal e execute:

```sh
cloudflared tunnel --url http://127.0.0.1:3000
```

O terminal imprime uma URL `https://...trycloudflare.com`. Pode aparecer erro 502 enquanto o SAE ainda não foi iniciado. Copie a URL e mantenha o terminal aberto. Quick Tunnels são destinados a teste e a URL pode mudar a cada reinício. Não use para serviço real de apoio.

### Domínio fixo (alternativa)

No painel Cloudflare, crie um túnel gerenciado, instale o conector conforme os comandos fornecidos pelo painel e publique um hostname próprio, por exemplo `sae.seudominio.com`, apontando para o serviço HTTP `http://127.0.0.1:3000`. Preserve o cabeçalho Host público; não reescreva para localhost. Permita WebSockets e não coloque desafios interativos na rota `/socket.io/`. Use regras de bypass de cache para a aplicação. Limite o acesso aos avaliadores/testadores, preferencialmente com Cloudflare Access ou controle institucional equivalente. Nunca exponha Flask, Ollama, o banco profissional ou arquivos `.env` diretamente. O conector e o Node devem rodar no mesmo host.

## 3. Configure as chamadas externas

No painel da Cloudflare, procure Realtime / TURN Service e crie uma TURN key. Copie o identificador da chave (TURN Key ID) e seu token secreto (TURN Key API Token). O token não é a credencial do túnel e não é enviado ao navegador. Consulte a documentação oficial: https://developers.cloudflare.com/realtime/turn/generate-credentials/

A disponibilidade e cobrança dependem da conta e do consumo. Confira https://developers.cloudflare.com/realtime/turn/ antes de habilitar, e monitore consumo. A aplicação limita emissões, mas não impõe um teto financeiro na conta. Sem credenciais, mantenha as chamadas públicas desabilitadas e demonstre apenas o chat.

Na raiz do projeto, copie `.env.cloudflare.example` para `.env` (ou edite o `.env` existente). Preencha:

```dotenv
HOST=127.0.0.1
PORT=3000
PROXY_LOOPBACK=1
CLOUDFLARE_TUNNEL=1
PUBLIC_ORIGIN=https://SEU-ENDERECO.trycloudflare.com
ELO_IA_MODELO=qwen3:4b-instruct
ELO_CHAMADAS=1
ELO_CHAMADAS_PUBLICAS=1
CF_TURN_KEY_ID=COLE_O_ID
CF_TURN_API_TOKEN=COLE_O_TOKEN_SECRETO
```

Substitua a URL pela origem real, sem barra final. Se optar por texto apenas, defina `ELO_CHAMADAS_PUBLICAS=0`. Não compartilhe o arquivo `.env`, a chave ou o token em repositórios, capturas de tela ou mensagens. Se a chave for exposta, revogue-a no painel. O servidor só confia nos cabeçalhos de IP do túnel em modo loopback, e não registra esses valores em disco; utiliza-os temporariamente para limitação de requisições.

## 4. Inicie e verifique

Windows: `start-cloudflare.bat`. Linux: `sh start-cloudflare.sh`. Mantenha o SAE, o túnel e opcionalmente Ollama em execução. O link HTTPS será impresso pelo SAE. Se o túnel for reiniciado e a URL mudar, altere `PUBLIC_ORIGIN` e reinicie o SAE.

Abra `https://SEU-ENDERECO/saude` (substitua pelo domínio real). Deve retornar `{"ok":true}`. Abra a página inicial pelo endereço público, não pelo localhost quando o modo público estiver ativo.

## 5. Teste com duas redes

1. Use dois dispositivos, por exemplo um computador conectado ao Wi-Fi e um celular com dados móveis (desligue o Wi-Fi no celular). Abra o mesmo link HTTPS.
2. Em um, selecione Buscar apoio. No outro, Oferecer apoio. Aceite as regras e confirme o pareamento.
3. Envie uma mensagem fictícia nos dois sentidos. Teste a avaliação e o encerramento.
4. Em uma nova sessão, solicite voz. Antes de aceitar no segundo dispositivo, confira que a câmera/microfone não foram ativados. Aceite dos dois lados, permita o acesso ao microfone e confirme que ambos ouvem.
5. Encerre a chamada, confirme que os indicadores de mídia desapareceram e teste vídeo. Teste silenciar, desativar a câmera e encerrar.
6. Se a rede bloquear mídia, a chamada deve informar erro e o chat continua. Em navegador Chromium, `chrome://webrtc-internals` permite verificar o par ICE selecionado e confirmar que a conexão usa candidato relay; não publique os detalhes do relatório.

Chamadas foram implementadas para o chat humano entre colegas, não para o bot nem para a fila profissional. Credenciais são individuais por chamada, com TTL de 3900 s (o chat dura no máximo 3600 s). O encerramento fecha a mídia no navegador e invalida a autorização da sala no servidor; credenciais já emitidas podem continuar válidas até o TTL. A plataforma não grava mídia. Voz, imagem e metadados podem revelar a identidade; participantes podem gravar externamente e a Cloudflare processa tráfego e metadados. Não prometa anonimato absoluto. Não exponha o protótipo a menores ou estudantes reais sem supervisão, controle de acesso, revisão de segurança e de privacidade. Use dados fictícios no Hackathon.

## Problemas comuns

| Sintoma | Verificação |
|---|---|
| 502 | SAE parado ou porta incorreta no túnel. |
| 421 | PUBLIC_ORIGIN não corresponde ao Host público ou Host foi reescrito. |
| Chat não conecta | Origem HTTPS incorreta, WebSockets bloqueados, regras de cache ou desafio Cloudflare interferindo. |
| Botões de voz/vídeo ausentes | Verifique as duas flags e as duas chaves; chamadas não existem na sessão de IA/profissional. |
| Erro ao preparar conexão | Verifique as chaves TURN, internet do servidor e disponibilidade da conta. |
| Mídia não conecta | Confira permissões, rede, TURN e suporte WebRTC; tente outro navegador/rede. |
| IA demora ou usa modo automático | Confira Ollama, modelo instalado e capacidade de RAM/CPU do servidor. |

## Testes automatizados

```sh
python -m pytest -q
npm run test:integracao
npm run test:publicacao
npx playwright install chromium
npm run test:chamadas
```

`test:publicacao` usa um proxy HTTPS e API TURN simulados: verifica pareamento, texto, origem, emissão de credenciais após consentimento, isolamento de salas e contingência sem chaves. Não comprova transmissão de mídia em redes reais nem acessibilidade pública. A última verificação deve ser feita com uma conta Cloudflare e dois dispositivos, conforme passo 5.

### Resultados desta entrega

- Python: 43 testes aprovados.
- Integração original: 2 testes aprovados.
- Publicação/TURN simulados: 4 testes aprovados.
- Teste de mídia com navegador: tentativa sem resultado conclusivo no ambiente de execução.
- Túnel real e TURN real: não testados, pois não foram fornecidas credenciais nem dois dispositivos em redes distintas.

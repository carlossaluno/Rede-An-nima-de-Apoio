# Atualização: análise emocional privada

O chat com IA foi desativado nesta versão. As instruções antigas sobre conversar com a IA ou instalar Ollama não se aplicam mais. Veja [o novo protocolo](SEGURANCA_EMOCIONAL.md).

# SAE — Sistema de Ajuda Estudantil — roteiro de 5 minutos

**Desenvolvido por Guilherme Marques Carneiro e Carlos Eduardo Cruz da Costa.**

Antes de apresentar, inicie o sistema com `start.bat` no Windows ou `sh start.sh` no Linux. Abra [a página inicial](http://127.0.0.1:3000) em dois perfis independentes. Use somente mensagens fictícias na demonstração.

| Tempo | O que apresentar | O que mostrar |
| --- | --- | --- |
| 0:00–0:45 | “O SAE aproxima quem precisa conversar de quem pode oferecer escuta. É um projeto de acolhimento entre estudantes do IFPI Campus Piripiri. O apoio profissional continua disponível pelos canais indicados.” | Página inicial, os dois papéis e o botão **Preciso de ajuda**. |
| 0:45–1:35 | “Entramos sem cadastro. O Python cria um apelido e um token temporário. O pareamento respeita a ordem de chegada em duas filas.” | Em uma sessão, clique em **Buscar apoio**, leia os combinados e entre na fila. Na segunda, clique em **Oferecer apoio**, mostre o guia de ouvintes e entre. Abra a sala que aparece automaticamente nas duas. |
| 1:35–2:25 | “O Socket.IO conecta as abas ao Node.js. O Node passa a mensagem ao Flask. O Python autoriza a sala, modera o texto e guarda o histórico no SQLite em memória enquanto a sessão estiver ativa.” | Digite “Estou preocupado com a prova de amanhã” na primeira sessão, mostre o indicador de digitação na segunda e envie. Responda com “Estou aqui para ouvir você”. |
| 2:25–3:25 | “O filtro pode bloquear uma ofensa e emitir, em particular, uma orientação de cuidado. Ele pode errar e não faz diagnóstico.” | Envie “Você é idiota” para mostrar o bloqueio. Combine previamente com o grupo se vai demonstrar um exemplo fictício e sensível de alerta, como “Não quero mais viver”. Compare as abas para mostrar que apenas o remetente recebe o aviso. |
| 3:25–4:20 | “O encerramento remove as mensagens e as credenciais da sessão. A avaliação é opcional e grava apenas contagens. As denúncias também são agregadas.” | Clique em **Encerrar**, confirme e mostre a avaliação nas duas sessões. Depois, pressione Voltar no navegador. O chat anterior não volta. Envie uma avaliação em uma aba e pule na outra. |
| 4:20–5:00 | “O Espaço de Bem-Estar reúne recursos para a rotina escolar. A interface se adapta a telas pequenas. O servidor precisa processar o texto e a tecnologia tem limites que estão documentados.” | Abra **Bem-estar**, inicie e pause a respiração guiada, alterne o tema e mostre a navegação compacta. |

Para perguntas da banca, tenha à mão o [README](README.md), o módulo de [moderação](backend-python/moderation.py), o [gerenciador de sessões](backend-python/sessions.py) e os [testes do núcleo](backend-python/tests/test_elo.py).

## Demonstração adicional: IA local

Em uma única aba, clique em **Conversar com IA**, aceite os combinados e envie uma mensagem fictícia sobre estudos. Mostre a resposta automática, o aviso de assistente virtual, a moderação, o encerramento e a avaliação. O pareamento humano continua separado. Explique a diferença entre o modo por regras (sem instalação) e o modelo generativo Ollama (opcional, local).


## Demonstração da versão 2
Mostre a página inicial simplificada; abra a IA e faça uma pergunta de seguimento; demonstre a moderação do texto e a exclusão do histórico. Se houver tempo, apresente o cadastro profissional fictício e mostre a separação das filas. Chamadas de voz e vídeo com consentimento dos dois participantes; para demonstrar em redes diferentes, configure o Cloudflare Tunnel e TURN conforme PUBLICACAO.md e teste previamente com dois dispositivos. O modelo Ollama deve ser baixado e testado antecipadamente. Não apresente como verificação automática do CRP ou serviço clínico.

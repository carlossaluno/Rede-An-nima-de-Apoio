# Atualização SAE — análise emocional e segurança

O chat de IA foi desativado. A conversa é entre pessoas. O check-in inicial é opcional e aparece para quem busca apoio de um colega ou profissional. Na avaliação final, o usuário pode indicar como está agora; essa resposta permanece na tela e não integra a avaliação agregada.

## Classificador e alertas
O classificador textual local, em `backend-python/analise_emocional.py`, compara palavras com um pequeno conjunto de exemplos sintéticos. Só é ativado por consentimento, e apenas o autor vê sua classificação. Não é um modelo generativo nem um instrumento clínico; pode errar, inclusive por ironia, negação, contexto ou linguagem figurada. A classificação não decide se há emergência. O filtro obrigatório de segurança é independente, inclusive quando o texto for bloqueado por abuso. Menções de morte podem gerar aviso de atenção; expressões críticas geram alerta de cuidado, sem afirmar intenção ou diagnóstico. Os contatos são CVV 188 para apoio emocional e SAMU 192 para emergência. Não há envio automático de alerta a autoridades ou terceiros, nem monitoramento humano contínuo.

## Localização
O usuário que busca apoio pode permitir ou recusar uma solicitação única da API de geolocalização do navegador. Funciona em HTTPS ou localhost, se autorizado. As coordenadas ficam exclusivamente em memória da página, podem ser copiadas pelo próprio usuário para informar um contato de confiança ou o serviço de emergência, e podem ser apagadas. Não entram no Socket.IO, no banco, no histórico ou no perfil. A localização é apagada no encerramento, cancelamento ou saída da página; pode ficar desatualizada durante a conversa. Não são enviadas ao parceiro nem ao servidor. Recusar não impede atendimento nem altera a segurança.

## Publicação
A atualização não exige Ollama nem serviço externo de IA. Funciona com as dependências existentes de Python e Node.js. No Render, faça Deploy latest commit. A implantação deve permanecer em demonstração supervisionada com dados fictícios até que a instituição valide privacidade, segurança, protocolo humano e resposta a emergências.

## Testes
Na pasta SAE: `python -m pytest` e `npm run test:integracao`. Os testes foram atualizados para cobrir classificação privada, rejeição de chat IA, check-in, alertas e descarte. A execução real dos testes e a validação no navegador e no Render devem ser realizadas antes de uso com estudantes.

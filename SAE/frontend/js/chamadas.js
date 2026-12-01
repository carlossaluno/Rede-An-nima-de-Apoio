import { chamar, socket } from './canal.js';
const $ = s => document.querySelector(s);
let salaAtual, aviso, id, tipo, pc, stream, filaIce=[], ofertaPendente=null, geracao=0, timer, sinais=Promise.resolve();
const dialog=$('#chamada-dialog');
const status=t=>$('#chamada-status').textContent=t;
const mostrar=s=>{status(s);if(!dialog.open)dialog.showModal();};
export function mostrarChamadas(permitidas){for(const b of ['voz','video']) $('#chamada-'+b).hidden=!permitidas;}
export function limparChamada(){
  geracao++;clearTimeout(timer);ofertaPendente=null;id=null;tipo=null;sinais=Promise.resolve();
  if(pc){pc.onicecandidate=null;pc.onconnectionstatechange=null;pc.close();pc=null;}
  stream?.getTracks().forEach(t=>t.stop());stream=null;filaIce=[];
  for(const v of ['local','remoto'])$('#video-'+v).srcObject=null;
  for(const b of ['videos','mudo','camera'])$('#chamada-'+b).hidden=true;
  $('#chamada-camera').textContent='Desligar câmera';$('#chamada-mudo').textContent='Silenciar';
  if(dialog.open)dialog.close();
}
async function enviar(acao,dados={},prazo=4500){const sala=salaAtual();if(!sala)throw Error('Conversa encerrada.');const r=await chamar(acao,{sala,id,...dados},false,prazo);if(!r.ok)throw Error(r.erro);return r;}
async function parar(){const chamada=id,sala=salaAtual();limparChamada();if(chamada&&sala&&socket.connected)try{await chamar('chamada_fim',{sala,id:chamada});}catch{}}
function falhar(msg){aviso(msg);void parar();}
function pedir(t){if(id||dialog.open)return;if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)return aviso('Chamadas exigem HTTPS ou localhost e um navegador compatível.');tipo=t;$('#chamada-aceitar').textContent='Concordar e convidar';$('#chamada-aceitar').hidden=false;mostrar('Iniciar chamada de '+t+'?');}
async function aceitar(){const b=$('#chamada-aceitar'),vez=geracao,sala=salaAtual();b.disabled=true;try{
  if(!id){const r=await enviar('chamada_pedir',{tipo,consentiu:true});if(vez!==geracao){if(id!==r.id&&socket.connected)void chamar('chamada_fim',{sala,id:r.id}).catch(()=>{});return;}id=r.id;b.hidden=true;status('Aguardando consentimento do outro participante…');}
  else{b.hidden=true;await enviar('chamada_aceitar',{consentiu:true});}
}catch(e){if(vez===geracao)falhar(e.message);}finally{b.disabled=false;}}
async function iniciar(d){
  if(id&&d.id!==id)return;id=d.id;tipo=d.tipo;const vez=++geracao;
  $('#chamada-aceitar').hidden=true;mostrar('Preparando conexão segura…');
  timer=setTimeout(()=>{if(vez===geracao)falhar('Não foi possível conectar a chamada. Continue pelo chat de texto.');},60000);
  try{
    const config=await enviar('chamada_ice',{},12000);if(vez!==geracao)return;
    if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection)throw Error('Chamadas exigem HTTPS e navegador compatível.');
    status('Solicitando acesso ao microfone'+(tipo==='video'?' e à câmera':'')+'…');
    const midia=await navigator.mediaDevices.getUserMedia({audio:true,video:tipo==='video'});
    if(vez!==geracao){midia.getTracks().forEach(t=>t.stop());return;}
    stream=midia;pc=new RTCPeerConnection({iceServers:config.iceServers,iceTransportPolicy:config.iceTransportPolicy});const conexao=pc;
    pc.onicecandidate=e=>{if(e.candidate&&vez===geracao)enviar('chamada_sinal',{sinal:{type:'ice',candidate:e.candidate.toJSON()}}).catch(()=>{if(vez===geracao)falhar('Falha na sinalização da chamada.');});};
    pc.ontrack=e=>{$('#video-remoto').srcObject=e.streams[0]||new MediaStream([e.track]);$('#video-remoto').play().catch(()=>{});};
    pc.onconnectionstatechange=()=>{if(vez!==geracao)return;clearTimeout(timer);switch(conexao.connectionState){case 'connected':status('Chamada conectada');break;case 'failed':case 'closed':falhar('Conexão de mídia interrompida.');break;case 'disconnected':status('Conexão instável. Tentando recuperar…');timer=setTimeout(()=>{if(vez===geracao)falhar('A chamada perdeu a conexão.');},15000);break;default:timer=setTimeout(()=>{if(vez===geracao)falhar('Não foi possível estabelecer a chamada.');},45000);}};
    stream.getTracks().forEach(t=>pc.addTrack(t,stream));$('#video-local').srcObject=stream;$('#chamada-videos').hidden=false;$('#chamada-videos').classList.toggle('somente-voz',tipo==='voz');$('#chamada-mudo').hidden=false;$('#chamada-camera').hidden=tipo!=='video';status('Conectando…');
    if(d.inicia){const offer=await conexao.createOffer();if(vez!==geracao)return;await conexao.setLocalDescription(offer);if(vez!==geracao)return;await enviar('chamada_sinal',{sinal:{type:'offer',sdp:offer.sdp}});}
    else if(ofertaPendente){const sinal=ofertaPendente;ofertaPendente=null;enfileirarSinal(sinal);}
  }catch(e){if(vez===geracao)falhar(e.name==='NotAllowedError'?'Permissão de câmera ou microfone negada.':e.message||'Não foi possível iniciar a chamada.');}
}
async function aplicarSinal(s,vez){
  if(vez!==geracao)return;
  if(!pc){if(s.type==='offer')ofertaPendente=s;else if(s.type==='ice'&&filaIce.length<200)filaIce.push(s.candidate);return;}
  const conexao=pc;
  if(s.type==='ice'){if(conexao.remoteDescription)await conexao.addIceCandidate(s.candidate);else if(filaIce.length<200)filaIce.push(s.candidate);return;}
  await conexao.setRemoteDescription({type:s.type,sdp:s.sdp});if(vez!==geracao)return;
  for(const c of filaIce.splice(0)){if(vez!==geracao)return;await conexao.addIceCandidate(c).catch(()=>{});}
  if(s.type==='offer'){const answer=await conexao.createAnswer();if(vez!==geracao)return;await conexao.setLocalDescription(answer);if(vez!==geracao)return;await enviar('chamada_sinal',{sinal:{type:'answer',sdp:answer.sdp}});}
}
function enfileirarSinal(s){const vez=geracao;sinais=sinais.then(()=>aplicarSinal(s,vez)).catch(()=>{if(vez===geracao)falhar('Falha na chamada.');});}
export function configurarChamadas(getSala,notificar){
  salaAtual=getSala;aviso=notificar;$('#chamada-voz').onclick=()=>pedir('voz');$('#chamada-video').onclick=()=>pedir('video');$('#chamada-aceitar').onclick=aceitar;$('#chamada-fim').onclick=parar;
  $('#chamada-mudo').onclick=()=>{const t=stream?.getAudioTracks()[0];if(t){t.enabled=!t.enabled;$('#chamada-mudo').textContent=t.enabled?'Silenciar':'Ativar microfone';}};
  $('#chamada-camera').onclick=()=>{const t=stream?.getVideoTracks()[0];if(t){t.enabled=!t.enabled;$('#chamada-camera').textContent=t.enabled?'Desligar câmera':'Ativar câmera';}};
  dialog.addEventListener('cancel',e=>{e.preventDefault();parar();});
  socket.on('chamada_convite',d=>{if(!salaAtual())return;id=d.id;tipo=d.tipo;$('#chamada-aceitar').hidden=false;$('#chamada-aceitar').textContent='Concordar e aceitar';mostrar('Você recebeu um convite de '+tipo+'.');});
  socket.on('chamada_aceita',iniciar);socket.on('chamada_sinal',d=>{if(d.id===id)enfileirarSinal(d.sinal);});socket.on('chamada_fim',limparChamada);socket.on('disconnect',limparChamada);
}

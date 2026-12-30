(function(){
  'use strict';
  const params=new URLSearchParams(location.search);
  let data={};
  try{data=JSON.parse(params.get('data')||'{}')}catch(_){data={}}
  const title=document.getElementById('title');
  const source=document.getElementById('source');
  const overlay=document.getElementById('overlay');
  const status=document.getElementById('status');
  const message=document.getElementById('message');
  const spinner=document.getElementById('spinner');
  const play=document.getElementById('play');
  const openPage=document.getElementById('openPage');
  const video=document.getElementById('video');
  const url=String(data.url||'');
  const ref=String(data.referer||'');
  title.textContent=data.title||'Reproductor';
  source.textContent=[data.provider||'',data.episode?'Episodio '+data.episode:''].filter(Boolean).join(' · ');
  document.getElementById('close').onclick=()=>window.KawaiiDesktop.closeWindow();
  window.addEventListener('keydown',e=>{if(e.key==='Escape')window.KawaiiDesktop.closeWindow();if(e.code==='Space'&&document.activeElement!==document.querySelector('button')){e.preventDefault();if(video.paused)video.play().catch(()=>{});else video.pause()}});
  function showFallback(text){
    spinner.hidden=true;status.textContent='No se pudo reproducir directamente';message.textContent=text||'Este host ofrece una página o formato no compatible; puedes abrir el enlace oficial en otra ventana.';overlay.hidden=false;openPage.hidden=false;play.hidden=true;
  }
  openPage.onclick=()=>window.KawaiiDesktop.openPage(url,data.title||'Anime · página oficial');
  function startPlayback(resolved){
    if(!resolved||resolved.needsWebView||!resolved.url){showFallback('El servidor no entregó una URL directa de vídeo verificable. Se respeta su página y sus controles.');return}
    const mediaUrl=window.KawaiiDesktop.streamUrl(resolved.url,ref,resolved.headers||{});
    overlay.hidden=false;spinner.hidden=true;status.textContent='Enlace directo preparado';message.textContent='Pulsa el botón para iniciar. La disponibilidad y las cabeceras dependen del host.';play.hidden=false;openPage.hidden=false;
    play.onclick=()=>{
      overlay.hidden=true;
      if(resolved.hls&&window.Hls&&window.Hls.isSupported()){
        const hls=new window.Hls({enableWorker:true,lowLatencyMode:false});
        hls.loadSource(mediaUrl);hls.attachMedia(video);
        hls.on(window.Hls.Events.MANIFEST_PARSED,()=>video.play().catch(()=>{overlay.hidden=false;status.textContent='Pulsa Play en el reproductor';message.textContent='El navegador requiere una interacción para comenzar.'}));
        hls.on(window.Hls.Events.ERROR,(_event,info)=>{if(info&&info.fatal){hls.destroy();showFallback('El host devolvió un error HLS o requiere condiciones de reproducción no verificadas. Puedes abrir la página del proveedor.')}});
      }else{
        video.src=mediaUrl;
        video.play().catch(()=>{overlay.hidden=false;status.textContent='Pulsa Play en el reproductor';message.textContent='El navegador requiere una interacción para comenzar.'});
      }
    };
    play.click();
  }
  if(!url){showFallback('No se recibió una URL para este episodio.');return}
  if(!window.KawaiiDesktop||!window.KawaiiDesktop.resolveStream){showFallback('El bridge de resolución no está disponible.');return}
  window.KawaiiDesktop.resolveStream(url,ref).then(startPlayback).catch(()=>showFallback());
  video.addEventListener('error',()=>{if(video.error)showFallback('El navegador no pudo decodificar el medio. Prueba la página oficial del proveedor.');});
})();

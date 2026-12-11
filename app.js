// instalação e uso offline
if('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js');
let convite=null;
addEventListener('beforeinstallprompt',e=>{
  e.preventDefault(); convite=e;
  const b=document.createElement('button');
  b.id='instalar'; b.className='b noprint'; b.textContent='Instalar aplicativo';
  b.style.cssText='position:fixed;right:16px;bottom:calc(16px + env(safe-area-inset-bottom,0px));z-index:9';
  b.onclick=async()=>{b.remove(); convite.prompt()};
  document.getElementById('instalar')?.remove(); document.body.appendChild(b);
});
addEventListener('appinstalled',()=>document.getElementById('instalar')?.remove());

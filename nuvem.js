// ---- dados compartilhados na nuvem (Supabase)
(()=>{
const C=window.CONFIG||{}, CFG=/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/i.test((C.url||'').trim())&&(C.chave||'').trim().length>20&&!/COLE/.test(C.chave);
const TAB='custoslog_estado';
let cli=null, email='', erro='', visto='', semNuvem=false, t=null, fila=Promise.resolve();
const ls={get:k=>{try{return JSON.parse(localStorage.getItem(k))}catch(e){return null}},set:(k,v)=>{try{v==null?localStorage.removeItem(k):localStorage.setItem(k,JSON.stringify(v))}catch(e){}}};
let base=ls.get('custoslog.nuvem.base'), baseTs=ls.get('custoslog.nuvem.ts')||0;
const guarda=()=>{ls.set('custoslog.nuvem.base',base);ls.set('custoslog.nuvem.ts',baseTs)};
// ---- juntar as alterações de duas pessoas (base = último ponto em comum)
const estavel=v=>v===undefined?'u':v===null||typeof v!=='object'?JSON.stringify(v):Array.isArray(v)?'['+v.map(estavel)+']':'{'+Object.keys(v).filter(k=>v[k]!==undefined).sort().map(k=>JSON.stringify(k)+':'+estavel(v[k]))+'}';
const igual=(a,b)=>estavel(a)===estavel(b);
const obj=v=>v&&typeof v==='object'&&!Array.isArray(v);
const vazio=v=>v===0||v===''||v===null||v===undefined||(typeof v==='object'&&!Object.keys(v).length);
function junta(b,l,r,cam,conf){
  if(igual(l,r)||igual(r,b))return l;
  if(igual(l,b))return r;
  if(l===undefined)return r; if(r===undefined)return l;
  if(obj(l)&&obj(r)){const o={};new Set([...Object.keys(r),...Object.keys(l)]).forEach(k=>{const v=junta(obj(b)?b[k]:undefined,l[k],r[k],cam.concat(k),conf);if(v!==undefined)o[k]=v});return o}
  if(Array.isArray(l)&&Array.isArray(r)){const B=Array.isArray(b)?b:[],todos=[...B,...l,...r];
    if(cam[0]==='log')return [...new Set([...l.filter(x=>!B.includes(x)),...r])].slice(0,80);
    const chave=cam[0]==='tipos'?'nome':'id';
    if(todos.every(x=>obj(x)&&x[chave]!==undefined)){const m=a=>new Map(a.map(x=>[x[chave],x])),mb=m(B),ml=m(l),mr=m(r);
      return [...new Set([...mr.keys(),...ml.keys()])].map(k=>junta(mb.get(k),ml.get(k),mr.get(k),cam.concat(k),conf)).filter(x=>x!==undefined)}
    if(todos.every(x=>typeof x==='string'))return [...r.filter(x=>l.includes(x)||!B.includes(x)),...l.filter(x=>!r.includes(x)&&!B.includes(x))]}
  if(b===undefined&&vazio(l))return r; if(b===undefined&&vazio(r))return l;
  conf.push(cam.join(' / '));return l}
function mescla(b,l,r){
  const conf=[],m=junta(b,l,r,[],conf);
  // mês que alguém acabou de fechar fica com os valores de quem fechou
  Object.keys(m.st||{}).forEach(k=>{if(m.st[k]!=='Fechado'||(b.st||{})[k]==='Fechado')return;
    const quem=(l.st||{})[k]==='Fechado'?((r.st||{})[k]==='Fechado'?null:l):r;if(!quem)return;const [cr,per]=k.split('|');
    (m.veic||[]).filter(v=>v.cr===cr).forEach(v=>{const c=per+'|'+v.id;if((quem.fech||{})[c])m.fech[c]=quem.fech[c]})});
  if(conf.length)m.log=[new Date().toLocaleString('pt-BR')+' – Duas pessoas alteraram o mesmo item ('+conf.slice(0,3).join('; ')+'): ficou o valor de '+(CU?CU.nome:'quem salvou por último'),...(m.log||[])].slice(0,80);
  return m}

const estado=()=>JSON.parse(JSON.stringify(S,(k,v)=>k==='imp'||k==='ui'||k==='ts'?undefined:v));
const hoje=()=>{const d=new Date(),p=v=>String(v).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}`};
const digitando=()=>{const e=document.activeElement;return !!e&&e.tagName==='INPUT'&&['text','number','password'].includes(e.type)&&e.value!==e.defaultValue};
function aplica(d){
  const ui=S.ui,im=S.imp,campos=()=>[...document.querySelectorAll('#m input,#m select')],i=campos().indexOf(document.activeElement);
  Object.keys(S).forEach(k=>delete S[k]);Object.assign(S,JSON.parse(JSON.stringify(d)));S.ui=ui;S.imp=im;
  try{localStorage.setItem(KEY,JSON.stringify(S,(k,v)=>k==='imp'?null:v))}catch(e){}
  if(CU)CU=(S.users||[]).find(x=>x.id===CU.id&&x.ativo)||null;
  R_(); if(i>=0)campos()[i]?.focus()}
const ok=r=>{if(r.error)throw r.error;return r.data};
const copiaDoDia=async(dados)=>{const c={...dados};delete c.users;
  ok(await cli.from(TAB).upsert({id:'backup-'+hoje(),json:JSON.stringify(c),ts:Date.now(),por:CU?CU.nome:''},{onConflict:'id',ignoreDuplicates:true}))};

async function ciclo(){
  if(!cli||!email)return;
  try{
    const cab=ok(await cli.from(TAB).select('ts').eq('id','estado').maybeSingle());
    if(!cab){semNuvem=true;erro=base?'Os dados sumiram da nuvem. Fale com o administrador.':'';mostra();return}
    semNuvem=false;
    if(!base||Number(cab.ts)!==baseTs||!igual(estado(),base)){
      const linha=ok(await cli.from(TAB).select('json,ts').eq('id','estado').single());
      const nuvem=JSON.parse(linha.json),ts=Number(linha.ts);
      if(!base){ // primeira conexão deste aparelho: valem os dados da nuvem
        if(perData().length)try{localStorage.setItem('custoslog.antes-da-nuvem',JSON.stringify(estado()))}catch(e){}
        base=nuvem;baseTs=ts;guarda();aplica(nuvem)}
      else{
        const local=estado();let final=local;
        if(!igual(nuvem,base)){if(digitando())return;final=mescla(base,local,nuvem);if(!igual(final,local))aplica(final);final=estado()}
        if(!igual(final,nuvem)){
          await copiaDoDia(nuvem);
          const novo=Math.max(Date.now(),ts+1);
          // só grava se ninguém tiver gravado desde a leitura
          const g=ok(await cli.from(TAB).update({json:JSON.stringify(final),ts:novo,dev:FB.dev,por:CU?CU.nome:''}).eq('id','estado').eq('ts',ts).select('ts'));
          if(!g.length){agenda();return}
          base=final;baseTs=novo;guarda()}
        else{base=final;baseTs=ts;guarda()}}}
    erro='';visto=new Date().toLocaleTimeString('pt-BR');mostra()
  }catch(e){erro=/fetch|network/i.test(e.message||'')?'Sem internet ou projeto pausado. As alterações ficam neste aparelho e serão juntadas depois.':'Erro na nuvem: '+(e.message||e.code);mostra()}}
const sincroniza=()=>fila=fila.then(ciclo,ciclo);
const agenda=()=>{if(email){clearTimeout(t);t=setTimeout(sincroniza,800)}};
setInterval(()=>{if(email)sincroniza()},15000);
addEventListener('online',()=>sincroniza());

// ---- telas
function caixa(){
  if(!CFG)return '<h3>Nuvem da empresa</h3><p class="neg">Falta preencher o arquivo config.js no GitHub com o endereço e a chave do Supabase.</p>';
  if(!email)return `<h3>Nuvem da empresa</h3><p><small>Entre uma vez em cada aparelho com o e-mail liberado.</small></p><p><input id="ne" type="email" placeholder="E-mail" style="width:100%"></p><p><input id="ns" type="password" placeholder="Senha da nuvem" style="width:100%"></p><button class="b" onclick="entrarNuvem()">Conectar à nuvem</button>${erro?'<p class="neg">'+esc(erro)+'</p>':''}`;
  const adm=CU&&CU.nivel==='admin';
  return `<h3>Nuvem da empresa</h3><p><b>${esc(email)}</b> ${base&&!erro&&!semNuvem?'<span class="tag pos">Compartilhando</span>':'<span class="tag neg">Não está compartilhando</span>'}</p>
  ${visto&&base?'<p><small>Conferido às '+visto+'</small></p>':''}${erro?'<p class="neg">'+esc(erro)+'</p>':''}
  ${semNuvem&&!base?(adm?'<p><button class="b" onclick="criarNuvem()">Enviar os meus dados para a nuvem</button></p>':'<p><small>A nuvem ainda está vazia. O administrador precisa enviar os dados primeiro.</small></p>'):''}
  ${adm&&base?'<p>Baixar a cópia de um dia: <input type="date" id="dcopia"> <button class="b g" onclick="baixarCopia()">Baixar</button></p>':''}
  <p><button class="b g" onclick="sairNuvem()">Desconectar este aparelho</button></p>`}
function mostra(){const c=document.getElementById('pbk');
  if(c&&!c.contains(document.activeElement)){const h=caixa();if(c.dataset.h!==h){c.innerHTML=h;c.dataset.h=h}}
  const a=document.getElementById('palerta'),mal=CU&&CFG&&(!email||erro);
  if(!mal){a?.remove();return}
  if(!a)document.getElementById('m').insertAdjacentHTML('afterbegin','<div class="box noprint" id="palerta"><span class="tag neg">Os dados não estão sendo compartilhados</span> <small>Veja o quadro Nuvem da empresa em Parâmetros.</small></div>')}
const quadro=(estilo)=>`<div class="box" id="pbk" ${estilo||''}>${caixa()}</div>`;
const _login=loginView; loginView=()=>_login()+quadro('style="max-width:360px;margin:0 auto"');
const _cfg=V.cfg; V.cfg=()=>{let h=_cfg();const i=h.indexOf('<div class="box"><h3>Sincronização com Supabase');if(i>=0)h=h.slice(0,i);return quadro()+h};
const _R=R_; R_=function(){_R();mostra()};
const _save=save; save=function(){_save();agenda()};
const _add=add; add=function(tp){_add(tp);if(tp==='gl'){const g=S.graos[U.per];g[g.length-1].id='g'+Date.now()+Math.random().toString(36).slice(2,6);save()}};

window.entrarNuvem=async()=>{const e=$('#ne').value.trim(),s=$('#ns').value;if(!e||!s){erro='Preencha o e-mail e a senha.';redesenha();return}
  try{const r=await cli.auth.signInWithPassword({email:e,password:s});if(r.error)throw r.error;email=r.data.user.email;erro='';
    cli.channel('custoslog').on('postgres_changes',{event:'*',schema:'public',table:TAB,filter:'id=eq.estado'},()=>sincroniza()).subscribe();
    await sincroniza();redesenha()}
  catch(x){erro=/invalid login/i.test(x.message||'')?'E-mail ou senha da nuvem incorretos.':'Não consegui conectar: '+(x.message||x.code);redesenha()}};
window.sairNuvem=async()=>{try{await cli.auth.signOut({scope:'local'})}catch(e){}email='';base=null;baseTs=0;erro='';guarda();redesenha()};
const redesenha=()=>{document.activeElement?.blur();R_()};
window.criarNuvem=async()=>{try{const d=estado(),ts=Date.now();
  ok(await cli.from(TAB).insert({id:'estado',json:JSON.stringify(d),ts,dev:FB.dev,por:CU?CU.nome:''}));base=d;baseTs=ts;semNuvem=false;erro='';guarda();visto=new Date().toLocaleTimeString('pt-BR');redesenha()}
  catch(e){erro=e.code==='42501'?'Este e-mail não está liberado na tabela custoslog_membros.':'Não consegui enviar: '+(e.message||e.code);redesenha()}};
window.baixarCopia=async()=>{const d=$('#dcopia').value;if(!d)return;try{const r=ok(await cli.from(TAB).select('json').eq('id','backup-'+d).maybeSingle());
  if(!r){erro='Não há cópia desse dia.';redesenha();return}await salvarArq('backup-'+d+'.json',r.json)}catch(e){erro=e.message;redesenha()}};

(async()=>{await BOOT;if(!CFG||!window.supabase){mostra();return}
  try{cli=window.supabase.createClient(C.url.trim(),C.chave.trim());
    const s=(await cli.auth.getSession()).data.session;if(s){email=s.user.email;
      cli.channel('custoslog').on('postgres_changes',{event:'*',schema:'public',table:TAB,filter:'id=eq.estado'},()=>sincroniza()).subscribe();
      await sincroniza()}
    redesenha()}catch(e){erro=e.message;mostra()}})();
})();

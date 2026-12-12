(()=>{
const $=s=>document.querySelector(s),dock=$('#dock'),dialog=$('#drawer'),box=$('#drawer div');
if(!dock)return;
const toggle=$('.md-header label[for="__drawer"]'),side=$('#__drawer');
toggle.setAttribute('role','button');toggle.setAttribute('aria-label','打开侧栏');toggle.tabIndex=0;
toggle.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();toggle.click()}};
function syncSide(){
 toggle.setAttribute('aria-expanded',String(side.checked));
 if(side.checked) $('.md-sidebar--primary a')?.focus({preventScroll:true});
}
side.addEventListener('change',syncSide);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&side.checked){side.checked=false;syncSide();toggle.focus()}
});
document.querySelector('.md-sidebar--primary')?.addEventListener('click',e=>{
 if(e.target.closest('a')){side.checked=false;syncSide()}
});
let last=scrollY;
addEventListener('scroll',()=>{
 if(Math.abs(scrollY-last)<8 && scrollY>30)return;
 dock.classList.toggle('away',scrollY>last && scrollY>80 && scrollY+innerHeight<document.documentElement.scrollHeight-12);
 last=scrollY
},{passive:true});
const open=()=>{dialog.showModal();dialog.scrollTop=0};
dialog.onclick=e=>{if(e.target===dialog||e.target.closest('a')||e.target.tagName==='IMG')dialog.close()};
dock.onclick=e=>{
 const action=e.target.closest('button')?.dataset.action;
 if(action==='back'){if(document.referrer.startsWith(location.origin+'/')&&history.length>1)history.back();else location.assign('/')}
 if(action==='top')scrollTo({top:0,behavior:'smooth'});
 if(action==='search'){$('[for="__search"]').click();$('.md-search__input').focus()}
 if(action==='toc'){
  box.replaceChildren();dialog.className='';
  const heads=document.querySelectorAll('article h1,article h2,article h3');
  heads.forEach((h,i)=>{h.id||='part-'+i;const a=document.createElement('a');a.href='#'+h.id;a.textContent=h.textContent;a.style.paddingLeft=h.tagName==='H3'?'24px':'4px';box.append(a)});
  if(heads.length<2)document.querySelectorAll('.related a').forEach(a=>box.append(a.cloneNode(true)));
  open()
 }
};
document.querySelectorAll('article img:not(.front img)').forEach(img=>{
 if(img.closest('a'))return;
 img.tabIndex=0;img.style.cursor='zoom-in';
 img.onclick=()=>{box.replaceChildren(img.cloneNode());dialog.className='zoom';open()};
 img.onkeydown=e=>{if(e.key==='Enter')img.click()}
});
})();

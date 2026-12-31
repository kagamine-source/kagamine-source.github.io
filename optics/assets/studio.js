'use strict';
const clock=document.querySelector('time');
if(clock){
 const f=new Intl.DateTimeFormat('en-GB',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit'});
 function update(){clock.textContent=f.format(new Date())}
 update();setInterval(update,1000);
}


const demo=document.querySelector('.demo');
if(demo){
 const captions={raw:'从三枚棋子中找到红车。',detect:'识别框标记棋种和阵营。',track:'红车中心在画面中线右侧。'};
 const steps=document.querySelectorAll('[data-view]');
 steps.forEach(btn=>btn.addEventListener('click',()=>{
   const mode=btn.dataset.view;
   demo.dataset.mode=mode;
   demo.querySelector('output').textContent=captions[mode];
   steps.forEach(other=>other.setAttribute('aria-pressed',String(other===btn)));
 }));
}
const copy=document.querySelector('[data-copy]');
if(copy){
 let timer;
 copy.onclick=async()=>{
   const addr=document.querySelector('.channels a').getAttribute('href').slice(7);
   let ok=false;
   try{await navigator.clipboard.writeText(addr);ok=true}
   catch{
     const field=document.createElement('textarea');
     field.value=addr;field.style.cssText='position:fixed;top:0;left:-800px';
     document.body.append(field);
     field.select();try{ok=document.execCommand('copy')}finally{field.remove();copy.focus()}
   }
   const state=document.querySelector('[role="status"]');
   state.textContent=ok?'邮箱地址已复制':'请选中邮箱地址复制';
   clearTimeout(timer);timer=setTimeout(()=>state.textContent='',2500);
 };
}
if('IntersectionObserver'in window&&!matchMedia('(prefers-reduced-motion:reduce)').matches){
 const io=new IntersectionObserver(entries=>entries.forEach(e=>{
   if(e.isIntersecting){
     e.target.animate([{opacity:0,transform:'translateY(28px)'},{opacity:1,transform:'none'}],{duration:650,easing:'cubic-bezier(.17,.76,.25,1)'});
     io.unobserve(e.target);
   }
 }));
 document.querySelectorAll('.selected,.notes article,.next').forEach(el=>io.observe(el));
}

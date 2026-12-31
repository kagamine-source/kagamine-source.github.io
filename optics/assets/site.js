'use strict';
// The images are original explanatory drawings. No camera access is used.
const demo = document.querySelector('.demo');
if (demo) {
  const steps = {
    frame:['frame','红车、黑马和黑卒的未标记示意图','在三枚棋子里寻找红车。'],
    chess:['chess','分别标有棋种和阵营的三个识别框','识别框标出棋子的位置和类别。'],
    offset:['offset','红车中心在画面中线右边，箭头表示向右的偏移量','红车在中线右侧，提示小车向右调整。']
  };
  const view=demo.querySelector('img');
  const buttons=demo.querySelectorAll('button');
  buttons.forEach(btn=>btn.addEventListener('click',()=>{
    const [src,alt,desc]=steps[btn.dataset.view];
    view.src='assets/'+src+'.svg';
    view.alt=alt;
    demo.querySelector('output').textContent=desc;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(btn===b)));
  }));
}
const copy=document.querySelector('[data-copy]');
if(copy){
  const status=document.querySelector('[role="status"]');
  const addr=document.querySelector('[href^="mailto:"]').getAttribute('href').slice(7);
  let delay;
  copy.addEventListener('click',async()=>{
    clearTimeout(delay);
    try{
      await navigator.clipboard.writeText(addr);
      status.textContent='邮箱地址已复制';
    }catch{
      const field=document.createElement('textarea');
      field.value=addr;
      field.style.cssText='position:fixed;left:-1000px;top:0';
      document.body.append(field);
      field.select();
      status.textContent=document.execCommand('copy')?'邮箱地址已复制':'请长按或选中邮箱地址复制';
      field.remove();
      copy.focus();
    }
    delay=setTimeout(()=>status.textContent='',2800);
  });
}

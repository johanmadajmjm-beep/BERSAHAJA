/* ══════════════════════════════════════
   1. CANVAS BACKGROUND — IT grid + nodes
══════════════════════════════════════ */
(function(){
  const canvas=document.getElementById('bgCanvas');
  const ctx=canvas.getContext('2d');
  let W,H,nodes=[];
  const NODE_COUNT=55;

  function resize(){
    W=canvas.width=window.innerWidth;
    H=canvas.height=window.innerHeight;
  }
  resize();
  window.addEventListener('resize',resize);

  for(let i=0;i<NODE_COUNT;i++){
    nodes.push({
      x:Math.random()*W,y:Math.random()*H,
      vx:(Math.random()-.5)*.4,vy:(Math.random()-.5)*.4,
      r:Math.random()*2+1,
      color:['rgba(79,142,247,','rgba(56,217,169,','rgba(181,123,238,'][Math.floor(Math.random()*3)]
    });
  }

  function draw(){
    ctx.clearRect(0,0,W,H);

    // Grid dots
    ctx.fillStyle='rgba(255,255,255,.018)';
    const gsp=48;
    for(let x=0;x<W;x+=gsp){
      for(let y=0;y<H;y+=gsp){
        ctx.beginPath();ctx.arc(x,y,1,0,Math.PI*2);ctx.fill();
      }
    }

    // Lines between close nodes
    for(let i=0;i<nodes.length;i++){
      for(let j=i+1;j<nodes.length;j++){
        const dx=nodes[i].x-nodes[j].x,dy=nodes[i].y-nodes[j].y;
        const d=Math.sqrt(dx*dx+dy*dy);
        if(d<140){
          const alpha=(1-d/140)*.12;
          ctx.strokeStyle=`rgba(79,142,247,${alpha})`;
          ctx.lineWidth=1;
          ctx.beginPath();ctx.moveTo(nodes[i].x,nodes[i].y);ctx.lineTo(nodes[j].x,nodes[j].y);ctx.stroke();
        }
      }
    }

    // Node dots
    nodes.forEach(n=>{
      const g=ctx.createRadialGradient(n.x,n.y,0,n.x,n.y,n.r*3);
      g.addColorStop(0,n.color+'0.8)');g.addColorStop(1,n.color+'0)');
      ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.x,n.y,n.r*3,0,Math.PI*2);ctx.fill();
      ctx.fillStyle=n.color+'1)';ctx.beginPath();ctx.arc(n.x,n.y,n.r,0,Math.PI*2);ctx.fill();

      // Move
      n.x+=n.vx;n.y+=n.vy;
      if(n.x<0||n.x>W)n.vx*=-1;
      if(n.y<0||n.y>H)n.vy*=-1;
    });

    requestAnimationFrame(draw);
  }
  draw();
})();

/* ══════════════════════════════════════
   2. FLOATING DATA PARTICLES
   (angka & simbol IT + kesehatan jiwa)
══════════════════════════════════════ */
(function(){
  const cont=document.getElementById('particles');
  const items=[
    '2.65','Baik','1.80','Sedang','ADL','3.00',
    '{ }','</>', '≥2.0','∑','≈','∂','Σ','μ',
    'Q2','Mar-25','Apr-25','ODDP','CG','KPI',
    '0.98','2.41','1.55','3.0','0.72','2.88',
    '💚','🧠','🌿','📊','💊','🤝',
    'n=80','avg','trend','↑','↓','→',
    'SELECT','xlsx','AI','JSON','API'
  ];

  for(let i=0;i<30;i++){
    const el=document.createElement('div');
    el.className='dp';
    el.textContent=items[Math.floor(Math.random()*items.length)];
    el.style.left=Math.random()*100+'%';
    el.style.animationDuration=(18+Math.random()*20)+'s';
    el.style.animationDelay=(-Math.random()*25)+'s';
    el.style.opacity=0;
    el.style.fontSize=(9+Math.random()*5)+'px';
    // Vary color
    const colors=['rgba(79,142,247,.3)','rgba(56,217,169,.25)','rgba(181,123,238,.25)','rgba(248,200,100,.2)'];
    el.style.color=colors[Math.floor(Math.random()*colors.length)];
    cont.appendChild(el);
  }
})();

/* ══════════════════════════════════════
   3. ANIMATED COUNTERS (live strip)
══════════════════════════════════════ */
function animCount(id,target,duration,prefix,suffix){
  const el=document.getElementById(id);
  if(!el)return;
  const start=performance.now();
  function update(now){
    const t=Math.min((now-start)/duration,1);
    const ease=1-Math.pow(1-t,3);
    el.textContent=prefix+Math.floor(ease*target)+suffix;
    if(t<1)requestAnimationFrame(update);
  }
  requestAnimationFrame(update);
}
setTimeout(()=>{
  animCount('cntOddp',5,1200,'','');
  animCount('cntCg',5,1400,'','');
  document.getElementById('cntScale').textContent='0 – 3';
  document.getElementById('cntAI').textContent='✓ AI';
},800);

/* ══════════════════════════════════════
   4. SCROLL ANIMATIONS
══════════════════════════════════════ */
const obs=new IntersectionObserver(entries=>{
  entries.forEach(e=>{if(e.isIntersecting){e.target.classList.add('visible');obs.unobserve(e.target);}});
},{threshold:.12});
document.querySelectorAll('.fade-in').forEach(el=>obs.observe(el));

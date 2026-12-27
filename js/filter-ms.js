/* filter-ms.js — compact dropdown UI for the horizontal filter-bar.
   Wraps the existing SEL/ALL/toggleDim/slAll/slClear/setTL/tlAll/tlClear
   logic in oddp.js (unchanged) with a dropdown open/close + label-summary layer. */
(function(){
  const DIMS = [
    {dim:'kab',   btn:'msBtnKab',  panel:'msPanelKab',  wrap:'msKab',  label:'Kabupaten'},
    {dim:'kec',   btn:'msBtnKec',  panel:'msPanelKec',  wrap:'msKec',  label:'Kecamatan'},
    {dim:'pk',    btn:'msBtnPK',   panel:'msPanelPK',   wrap:'msPK',   label:'Puskesmas'},
    {dim:'desa',  btn:'msBtnDesa', panel:'msPanelDesa', wrap:'msDesa', label:'Desa'},
    {dim:'nama',  btn:'msBtnNama', panel:'msPanelNama', wrap:'msNama', label:'Filter ODDP'},
  ];
  const TL = {btn:'msBtnTL', panel:'msPanelTL', wrap:'msTL'};

  function closeAll(except){
    document.querySelectorAll('.ms.open').forEach(w=>{
      if(w.id===except) return;
      w.classList.remove('open');
      const panel=w.querySelector('.ms-panel'); if(panel) panel.hidden=true;
    });
  }

  function wireToggle(wrapId, btnId, panelId){
    const wrap=document.getElementById(wrapId), btn=document.getElementById(btnId), panel=document.getElementById(panelId);
    if(!wrap||!btn||!panel) return;
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      const isOpen = wrap.classList.contains('open');
      closeAll(isOpen ? null : wrapId);
      if(isOpen){ wrap.classList.remove('open'); panel.hidden=true; }
      else { wrap.classList.add('open'); panel.hidden=false;
        const r=btn.getBoundingClientRect();
        panel.classList.toggle('ms-right', r.left+280>window.innerWidth);
      }
    });
    panel.addEventListener('click', e=>e.stopPropagation());
  }

  document.addEventListener('click', ()=>closeAll(null));
  document.addEventListener('keydown', e=>{ if(e.key==='Escape') closeAll(null); });

  DIMS.forEach(d=>wireToggle(d.wrap, d.btn, d.panel));
  wireToggle(TL.wrap, TL.btn, TL.panel);

  function labelFor(count, label){
    if(count===0) return 'Semua';
    if(count===1) return label==='__single__' ? label : (count+' dipilih');
    return count+' dipilih';
  }

  function updateMsLabels(){
    if(typeof SEL === 'undefined') return;
    DIMS.forEach(d=>{
      const btn=document.getElementById(d.btn);
      if(!btn) return;
      const n = SEL[d.dim] ? SEL[d.dim].size : 0;
      if(n===0){ btn.textContent='Semua'; btn.classList.remove('has-sel'); return; }
      if(n===1){ btn.textContent=[...SEL[d.dim]][0]; }
      else { btn.textContent=n+' dipilih'; }
      btn.classList.add('has-sel');
    });
    const tlBtn=document.getElementById(TL.btn);
    if(tlBtn && typeof SEL!=='undefined' && SEL.tl){
      const n=SEL.tl.size;
      if(n===0){ tlBtn.textContent='Semua'; tlBtn.classList.remove('has-sel'); }
      else { tlBtn.textContent = n+' dipilih'; tlBtn.classList.add('has-sel'); }
    }
  }
  window.updateMsLabels = updateMsLabels;

  /* Wrap existing filter functions so label updates happen automatically,
     without touching their original implementation in oddp.js */
  ['toggleDim','slAll','slClear','setTL','tlAll','tlClear'].forEach(fnName=>{
    const orig = window[fnName];
    if(typeof orig !== 'function') return;
    window[fnName] = function(...args){
      const ret = orig.apply(this, args);
      updateMsLabels();
      return ret;
    };
  });

  // initial label sync once data has loaded
  const iv = setInterval(()=>{
    if(typeof SEL !== 'undefined'){ updateMsLabels(); clearInterval(iv); }
  }, 300);
  setTimeout(()=>clearInterval(iv), 15000);
})();

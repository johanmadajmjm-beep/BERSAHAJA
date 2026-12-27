/* filter-ms.js — compact dropdown UI for the horizontal filter-bar.
   Wraps existing filter logic (unchanged) with a dropdown open/close + label-summary layer.
   Works with two filter conventions used across BERSAHAJA pages:
   - ODDP/Caregiver/Nakes: SEL[dim] empty Set = "all selected"; functions toggleDim/slAll/slClear/setTL/tlAll/tlClear
   - Kader: SEL[dim] full Set = "all selected"; functions toggleF/slAll/slClear (no Timeline/setTL) */
(function(){
  // btn/panel ids follow the convention msBtn<Cap>/msPanel<Cap>/ms<Cap>, auto-derived from data-dim on the wrapper
  function closeAll(except){
    document.querySelectorAll('.ms.open').forEach(w=>{
      if(w.id===except) return;
      w.classList.remove('open');
      const panel=w.querySelector('.ms-panel'); if(panel) panel.hidden=true;
    });
  }
  function wireToggle(wrap){
    const btn=wrap.querySelector('.ms-btn'), panel=wrap.querySelector('.ms-panel');
    if(!btn||!panel) return;
    btn.addEventListener('click', e=>{
      e.stopPropagation();
      const isOpen = wrap.classList.contains('open');
      closeAll(isOpen ? null : wrap.id);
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

  const allWraps = Array.from(document.querySelectorAll('.ms[data-dim]'));
  allWraps.forEach(wireToggle);

  function totalCountFor(dim){
    // best-effort total item count for a dim, to detect "all selected" under the full-Set convention.
    // Prefer ALL[dim] (ODDP/Caregiver: pre-computed full value list per dim, unaffected by active filters).
    if(typeof ALL !== 'undefined' && ALL[dim]) return ALL[dim].length;
    // Fallback: derive from RAW. Field names vary: ODDP/Caregiver prefix with "_" (e.g. r._kab),
    // Kader/Nakes use the bare key (e.g. r.kab). Try "_"+dim first, then dim, pick whichever yields >1 unique value.
    if(typeof RAW !== 'undefined' && Array.isArray(RAW)){
      try{
        const cUnder = new Set(RAW.map(r=>r['_'+dim])).size;
        const cBare = new Set(RAW.map(r=>r[dim])).size;
        if(cUnder>1 && cBare<=1) return cUnder;
        if(cBare>1 && cUnder<=1) return cBare;
        return Math.max(cUnder,cBare);
      }catch(e){ return null; }
    }
    return null;
  }

  function updateMsLabels(){
    if(typeof SEL === 'undefined') return;
    allWraps.forEach(wrap=>{
      const dim = wrap.getAttribute('data-dim');
      const btn = wrap.querySelector('.ms-btn');
      if(!btn || !SEL[dim]) return;
      const n = SEL[dim].size;
      const total = totalCountFor(dim);
      const isAll = (n===0) || (total!==null && n===total);
      if(isAll){ btn.textContent='Semua'; btn.classList.remove('has-sel'); return; }
      if(n===1){ btn.textContent=[...SEL[dim]][0]; }
      else { btn.textContent=n+' dipilih'; }
      btn.classList.add('has-sel');
    });
  }
  window.updateMsLabels = updateMsLabels;

  ['toggleDim','toggleF','toggleTL','slAll','slClear','setTL','tlAll','tlClear'].forEach(fnName=>{
    const orig = window[fnName];
    if(typeof orig !== 'function') return;
    window[fnName] = function(...args){
      const ret = orig.apply(this, args);
      updateMsLabels();
      return ret;
    };
  });

  const iv = setInterval(()=>{
    if(typeof SEL !== 'undefined'){ updateMsLabels(); clearInterval(iv); }
  }, 300);
  setTimeout(()=>clearInterval(iv), 15000);
})();

var GAS_URL = 'https://script.google.com/macros/s/AKfycbzBjyrkhksYbQhv6RxnzHe_6j4QT_bzmeLdWjvwIL9AJnCITyylm3tlVJr9rJHaHm4i3g/exec';
var TOKEN = localStorage.getItem('bersahaja_token');
if(!TOKEN){ window.location.href='../index.html'; }

var RAW=[], CH={};
var SEL={bulan:new Set(),kab:new Set(),kec:new Set(),pk:new Set(),desa:new Set(),nakes:new Set()};
Chart.defaults.color='#2C2C2C';Chart.defaults.borderColor='#E0E0E0';Chart.defaults.font.family="'Inter',system-ui,sans-serif";Chart.defaults.font.size=10;
if(window.ChartDataLabels){Chart.register(ChartDataLabels);Chart.defaults.set('plugins.datalabels',{display:false});}
function svg(p,c){return '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="'+(c||'currentColor')+'" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'+p+'</svg>';}
var SVG={
  users:svg('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'),
  clip:svg('<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>'),
  brain:svg('<path d="M12 5a3 3 0 1 0-5.997.142 4 4 0 0 0-2.526 5.77 4 4 0 0 0 .556 6.588A4 4 0 1 0 12 18Z"/><path d="M12 5a3 3 0 1 1 5.997.142 4 4 0 0 1 2.526 5.77 4 4 0 0 1-.556 6.588A4 4 0 1 1 12 18Z"/>'),
  pin:svg('<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>'),
  hosp:svg('<path d="M12 6v4"/><path d="M14 8h-4"/><path d="M4 22V4a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v18Z"/><path d="M10 22v-3a2 2 0 1 1 4 0v3"/>'),
  steth:svg('<path d="M4.8 2.3A.3.3 0 1 0 5 2H4a2 2 0 0 0-2 2v5a6 6 0 0 0 12 0V4a2 2 0 0 0-2-2h-1"/><path d="M8 15v1a6 6 0 0 0 12 0v-4"/><circle cx="20" cy="10" r="2"/>')
};
function resizeAll(){Object.values(CH).forEach(c=>{try{c.resize();}catch(e){}});}
var _rt;window.addEventListener('resize',function(){clearTimeout(_rt);_rt=setTimeout(function(){updateHeights();resizeAll();},150);});
function colorsFor(vals){var out=[];var mx=Math.max.apply(null,vals.map(function(x){return typeof x==='number'?x:-Infinity;}));for(var i=0;i<vals.length;i++)out.push(vals[i]===mx?'#F59E0B':'#111827');return out;}
function barLabelPlugin(horizontal){return {afterDatasetsDraw:function(chart){var ctx=chart.ctx;ctx.save();ctx.font='bold 10px Inter';ctx.fillStyle='#111827';chart.data.datasets.forEach(function(ds,di){var meta=chart.getDatasetMeta(di);meta.data.forEach(function(el,i){var v=ds.data[i];if(v===null||v===undefined||v==='')return;if(horizontal){ctx.textAlign='left';ctx.textBaseline='middle';ctx.fillText(v,el.x+6,el.y);}else{ctx.textAlign='center';ctx.textBaseline='bottom';ctx.fillText(v,el.x,el.y-4);}});});ctx.restore();}};}
function lineLabelPlugin(){return {afterDatasetsDraw:function(chart){var ctx=chart.ctx;ctx.save();ctx.font='bold 10px Inter';ctx.fillStyle='#111827';ctx.textAlign='center';ctx.textBaseline='bottom';var meta=chart.getDatasetMeta(0);meta.data.forEach(function(el,i){var v=chart.data.datasets[0].data[i];if(v===null||v===undefined)return;ctx.fillText(v,el.x,el.y-8);});ctx.restore();}};}



function normBulan(v){if(v===null||v===undefined||v==='')return '';var s=String(v).trim();var m=s.match(/^(\d{4})-(\d{2})$/);if(m)return m[1]+'-'+m[2];if(/^\d{1,2}\/\d{4}$/.test(s)){var q=s.split('/');return q[1]+'-'+String(parseInt(q[0])).padStart(2,'0');}if(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)){var w=s.split('/');return w[2]+'-'+String(parseInt(w[1])).padStart(2,'0');}if(/^\d+(\.\d+)?$/.test(s)){var sn=parseFloat(s);if(sn>20000&&sn<80000){var ds=new Date(Date.UTC(1899,11,30)+Math.round(sn)*86400000);return ds.getUTCFullYear()+'-'+String(ds.getUTCMonth()+1).padStart(2,'0');}}if(/\d{4}-\d{2}-\d{2}/.test(s)){var d=new Date(s);if(!isNaN(d)){var l=new Date(d.getTime()+8*3600*1000);return l.getUTCFullYear()+'-'+String(l.getUTCMonth()+1).padStart(2,'0');}}return s;}
function bulanLabel(k){var kk=normBulan(k);var m=String(kk).match(/^(\d{4})-(\d{2})$/);if(!m)return kk;var A=['','Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];return A[parseInt(m[2])]+'-'+m[1].substring(2);}

window.addEventListener('DOMContentLoaded', function(){ fetchData(false); });
function doLogout(){localStorage.clear();window.location.href='../index.html';}
function refreshData(){fetchData(true);}
function toggleSB(id){var b=document.getElementById(id);var c=document.getElementById('chv-'+id);var open=b.style.maxHeight!=='0px'&&b.style.display!=='none';if(open){b.style.maxHeight='0px';b.style.display='none';c.classList.remove('open');}else{b.style.display='block';b.style.maxHeight='400px';c.classList.add('open');}}
function toggleMobileSidebar(){document.getElementById('sidebar').classList.toggle('open');}

function fetchData(msg){
  var btn=document.getElementById('refreshBtn');
  if(btn){btn.textContent='⏳';btn.disabled=true;}
  gasFetchSWR('nakes', TOKEN, function(d, meta){
    if(btn){btn.textContent='🔄 Refresh';btn.disabled=false;}
    if(!d.success){ if(d.error&&d.error.indexOf('login')>=0){window.location.href='../index.html';return;} showToast('⚠️ '+d.error); return; }
    RAW=(d.rows||[]).map(function(r){return{
      nakes:String(r.nama_nakes||'').trim(), jabatan:String(r.jabatan||'').trim(), jk:String(r.jk||'').trim(), umur:String(r.umur||'').trim(), kontak:String(r.kontak||'').trim(),
      asal_pk:String(r.asal_pk||'').trim(), pk:String(r.asal_pk||'').trim(),
      kab:String(r.kab||'').trim(), kec:String(r.kec||'').trim(), desa:String(r.desa||'').trim(),
      bulan:normBulan(r.bulan), oddp:String(r.nama_oddp||'').trim(),
      tgl:String(r.tgl_kunjungan||'').trim(), kunjungan:String(r.kunjungan||'').trim(),
      observasi:String(r.hasil_observasi||'').trim(), tantangan:String(r.tantangan||'').trim(),
      rtl:String(r.rtl||'').trim(), catatan:String(r.catatan||'').trim(), co:String(r.co||'').trim()
    };}).filter(r=>r.nakes);
    initFilters(); render();
    requestAnimationFrame(function(){ updateHeights(); resizeAll(); });
    if(msg!==false && !meta.fromCache)showToast('✅ Data Kader dimuat: '+RAW.length+' baris');
  }, { onError: function(e){ if(btn){btn.textContent='🔄 Refresh';btn.disabled=false;} showToast('⚠️ Gagal terhubung: '+e.message); } });
}

function uniq(a){return [...new Set(a)].filter(Boolean).sort();}
function initFilters(){
  ['bulan','kab','kec','pk','desa','nakes'].forEach(k=>{ SEL[k]=new Set(uniq(RAW.map(r=>r[k]))); });
  buildAllLists();
}
function buildAllLists(){
  buildBulan(); buildFB('kab','kabList'); buildFB('kec','kecList'); buildFB('pk','pkList'); buildFB('desa','desaList'); buildFB('nakes','nakesList');
}
function buildBulan(){
  var items=uniq(RAW.map(r=>r.bulan));
  document.getElementById('bulanList').innerHTML=items.map(it=>'<button class="fb '+(SEL.bulan.has(it)?'on':'')+'" onclick="toggleF(\'bulan\',\''+it+'\',this)">📅 '+bulanLabel(it)+'</button>').join('');
}
function buildFB(key,elId){
  var items=uniq(RAW.map(r=>r[key]));
  var colors={kab:'#111827',kec:'#111827',pk:'#111827',desa:'#111827',nakes:'#111827'};
  document.getElementById(elId).innerHTML=items.map(it=>'<button class="fb '+(SEL[key].has(it)?'on':'')+'" onclick="toggleF(\''+key+'\',\''+encodeURIComponent(it)+'\',this,1)"><span class="fb-dot" style="background:'+(colors[key]||'#111827')+'"></span>'+esc(it)+'</button>').join('');
}
function toggleF(key,val,btn,enc){var v=enc?decodeURIComponent(val):val;if(SEL[key].has(v))SEL[key].delete(v);else SEL[key].add(v);btn.classList.toggle('on');render();}
function slAll(key){SEL[key]=new Set(uniq(RAW.map(r=>r[key])));if(key==='bulan')buildBulan();else buildFB(key,key+'List');render();}
function slClear(key){SEL[key]=new Set();if(key==='bulan')buildBulan();else buildFB(key,key+'List');render();}

function getFiltered(){
  function ok(set,v){return v===''||v===null||v===undefined||set.has(v);}
  return RAW.filter(r=>ok(SEL.bulan,r.bulan)&&ok(SEL.kab,r.kab)&&ok(SEL.kec,r.kec)&&ok(SEL.pk,r.pk)&&ok(SEL.desa,r.desa)&&ok(SEL.nakes,r.nakes));
}

function render(){
  var data=getFiltered();
  document.getElementById('kpiGrid').innerHTML=
    kpi(SVG.steth,uc(data,'nakes'),'Total Nakes','#F59E0B')+
    kpi(SVG.clip,data.length,'Total Kunjungan','#111827')+
    kpi(SVG.brain,uc(data,'oddp'),'ODDP Terjangkau','#111827')+
    kpi(SVG.pin,uc(data,'desa'),'Desa Terlayani','#111827')+
    kpi(SVG.hosp,uc(data,'pk'),'Puskesmas Terlibat','#111827');
  renderCharts(data); renderTable(data);
}
function kpi(ic,v,l,c){return '<div class="kpi-card"><div class="ki">'+ic+'</div><div class="kv" style="color:'+c+'">'+v+'</div><div class="kl">'+l+'</div></div>';}
function uc(data,f){return new Set(data.map(r=>r[f]).filter(Boolean)).size;}

function renderCharts(data){
  var byKec={};data.forEach(r=>{if(r.kec)byKec[r.kec]=(byKec[r.kec]||0)+1;});
  var kk=Object.keys(byKec).sort((a,b)=>byKec[b]-byKec[a]);
  drawBar('chartKec',kk,kk.map(k=>byKec[k]),'#F59E0B');
  var byB={};data.forEach(r=>{if(r.bulan)byB[r.bulan]=(byB[r.bulan]||0)+1;});
  var bk=Object.keys(byB).sort();
  drawLine('chartBulan',bk.map(bulanLabel),bk.map(k=>byB[k]),'#f59e0b');
  var byD={};data.forEach(r=>{if(r.desa)byD[r.desa]=(byD[r.desa]||0)+1;});
  var dk=Object.keys(byD).sort((a,b)=>byD[b]-byD[a]).slice(0,15);
  drawBar('chartDesa',dk,dk.map(k=>byD[k]),'#111827');
  var byP={};data.forEach(r=>{if(r.pk)byP[r.pk]=(byP[r.pk]||0)+1;});
  var pk=Object.keys(byP).sort((a,b)=>byP[b]-byP[a]).slice(0,15);
  drawBar('chartPK',pk,pk.map(k=>byP[k]),'#111827');
}
function drawBar(id,l,v,c){if(CH[id])CH[id].destroy();CH[id]=new Chart(document.getElementById(id),{type:'bar',data:{labels:l,datasets:[{data:v,backgroundColor:colorsFor(v),borderRadius:6,maxBarThickness:48}]},options:{layout:{padding:{top:20}},plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}}},responsive:true,maintainAspectRatio:false,resizeDelay:100},plugins:[barLabelPlugin(false)]});}
function drawBarH(id,l,v,c){if(CH[id])CH[id].destroy();var el=document.getElementById(id);el.parentElement.style.height=Math.max(200,l.length*30+50)+'px';CH[id]=new Chart(el,{type:'bar',data:{labels:l,datasets:[{data:v,backgroundColor:colorsFor(v),borderRadius:5,maxBarThickness:24}]},options:{indexAxis:'y',layout:{padding:{right:28}},responsive:true,maintainAspectRatio:false,resizeDelay:100,plugins:{legend:{display:false}},scales:{x:{beginAtZero:true,ticks:{precision:0}},y:{ticks:{font:{size:10}}}}},plugins:[barLabelPlugin(true)]});}
function drawLine(id,l,v,c){if(CH[id])CH[id].destroy();CH[id]=new Chart(document.getElementById(id),{type:'line',data:{labels:l,datasets:[{data:v,borderColor:c,backgroundColor:c+'22',fill:true,tension:.3,pointRadius:4,pointBackgroundColor:c}]},options:{layout:{padding:{top:20}},plugins:{legend:{display:false}},scales:{y:{beginAtZero:true,ticks:{precision:0}}},responsive:true,maintainAspectRatio:false,resizeDelay:100},plugins:[lineLabelPlugin()]});}

function renderTable(data){
  document.getElementById('rowCount').textContent=data.length+' kunjungan';
  var sEl=document.getElementById('narasiSummary'), lEl=document.getElementById('narasiList');
  if(!data.length){ sEl.innerHTML=''; lEl.innerHTML='<div style="padding:30px;text-align:center;color:var(--text3);font-size:13px">Tidak ada data untuk filter ini.</div>'; return; }

  // ── STATISTIK RINGKASAN ──
  var _nk=function(v){return String(v==null?'':v).trim().toLowerCase().replace(/\s+/g,' ');};
  var nNakes=new Set(data.filter(r=>r.nakes).map(r=>_nk(r.nakes)+'|'+_nk(r.kab)+'|'+_nk(r.desa)+'|'+_nk(r.asal_pk))).size;
  var nOddp=new Set(data.filter(r=>r.oddp).map(r=>_nk(r.oddp)+'|'+_nk(r.kab)+'|'+_nk(r.desa)+'|'+_nk(r.asal_pk))).size;
  var nDesa=new Set(data.map(r=>r.desa).filter(Boolean)).size;
  var nPK=new Set(data.map(r=>r.asal_pk).filter(Boolean)).size;
  var adaObs=data.filter(r=>r.observasi).length;
  var adaTantangan=data.filter(r=>r.tantangan).length;
  var adaRTL=data.filter(r=>r.rtl).length;
  var adaCatatan=data.filter(r=>r.catatan).length;
  var periode=[...new Set(data.map(r=>r.bulan).filter(Boolean))].sort().map(bulanLabel).join(', ');

  sEl.innerHTML=
    '<div style="background:linear-gradient(135deg,rgba(245,158,11,.08),rgba(139,92,246,.04));border:1px solid rgba(245,158,11,.2);border-radius:12px;padding:16px 18px;font-size:13px;line-height:1.9;color:var(--text2);margin-bottom:12px">'+
      'Selama periode <strong style="color:var(--text)">'+esc(periode||'-')+'</strong>, sebanyak <strong style="color:#F59E0B">'+nNakes+' tenaga kesehatan</strong> dari <strong style="color:#F59E0B">'+nPK+' puskesmas</strong> melakukan <strong style="color:#F59E0B">'+data.length+' kunjungan</strong> kepada <strong style="color:#F59E0B">'+nOddp+' ODDP</strong> di <strong style="color:#F59E0B">'+nDesa+' desa</strong>. '+
      'Tercatat <strong style="color:#111827">'+adaObs+'</strong> hasil observasi, <strong style="color:#f59e0b">'+adaTantangan+'</strong> tantangan lapangan, dan <strong style="color:#111827">'+adaRTL+'</strong> rencana tindak lanjut yang terdokumentasi.'+
    '</div>'+
    '<div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px">'+
      miniStat('Observasi Terisi',adaObs,data.length,'#111827')+
      miniStat('Ada Tantangan',adaTantangan,data.length,'#f59e0b')+
      miniStat('RTL Tersusun',adaRTL,data.length,'#111827')+
      miniStat('Catatan Tambahan',adaCatatan,data.length,'#111827')+
    '</div>';

  // ── KARTU NARATIF PER KUNJUNGAN ──
  // Urutkan: yang ada tantangan di atas (prioritas tindak lanjut)
  var sorted=data.slice().sort(function(a,b){return (b.tantangan?1:0)-(a.tantangan?1:0);});
  lEl.innerHTML=sorted.map(function(r){
    var blocks='';
    if(r.observasi) blocks+=narBlock('Hasil Observasi','#111827',r.observasi);
    if(r.tantangan) blocks+=narBlock('Tantangan','#f59e0b',r.tantangan);
    if(r.rtl)       blocks+=narBlock('Rencana Tindak Lanjut','#111827',r.rtl);
    if(r.catatan)   blocks+=narBlock('Catatan','#111827',r.catatan);
    if(!blocks) blocks='<div style="font-size:11px;color:var(--text3);font-style:italic">Tidak ada catatan observasi/tantangan/RTL.</div>';
    var flag=r.tantangan?'<span style="width:8px;height:8px;border-radius:50%;background:#f59e0b;display:inline-block" title="Ada tantangan"></span>':'';
    return '<div style="border:1px solid var(--border);border-radius:12px;padding:14px 16px;background:var(--surface2)">'+
      '<div style="display:flex;flex-wrap:wrap;align-items:center;gap:8px;margin-bottom:10px">'+
        flag+
        '<span style="font-weight:700;color:var(--text);font-size:13px">'+esc(r.nakes)+'</span>'+
        (r.jabatan?'<span style="font-size:10px;padding:2px 8px;border-radius:10px;background:rgba(245,158,11,.15);color:#F59E0B">'+esc(r.jabatan)+'</span>':'')+
        '<span style="font-size:11px;color:var(--text3)">mengunjungi</span>'+
        '<span style="font-weight:600;color:var(--text);font-size:12px">'+esc(r.oddp||'-')+'</span>'+
        '<span style="margin-left:auto;font-size:10px;color:var(--text3)">'+esc(r.asal_pk||'')+(r.kec?' · '+esc(r.kec):'')+(r.desa?' · '+esc(r.desa):'')+' · '+esc(bulanLabel(r.bulan))+(r.tgl?' · '+esc(r.tgl):'')+'</span>'+
      '</div>'+ blocks +
    '</div>';
  }).join('');
}
function miniStat(lbl,val,total,color){
  var pct=total?Math.round(val/total*100):0;
  return '<div style="background:var(--surface2);border:1px solid var(--border);border-radius:10px;padding:10px 12px">'+
    '<div style="font-size:20px;font-weight:800;color:'+color+';line-height:1">'+val+'</div>'+
    '<div style="font-size:10px;color:var(--text2);margin-top:3px">'+lbl+'</div>'+
    '<div style="height:4px;background:var(--border);border-radius:2px;margin-top:6px;overflow:hidden"><div style="height:100%;width:'+pct+'%;background:'+color+'"></div></div>'+
  '</div>';
}
function narBlock(label,color,text){
  return '<div style="margin-bottom:8px"><div style="font-size:10px;font-weight:700;color:'+color+';text-transform:uppercase;letter-spacing:.04em;margin-bottom:3px;display:flex;align-items:center;gap:5px"><span style="width:6px;height:6px;border-radius:50%;background:'+color+';display:inline-block"></span>'+label+'</div>'+
    '<div style="font-size:12px;color:var(--text2);line-height:1.6;padding-left:11px">'+esc(text)+'</div></div>';
}


function updateHeights(){
  var nav=document.querySelector('.nav'); if(!nav)return;
  var nh=nav.offsetHeight;
  document.documentElement.style.setProperty('--nav-h', nh+'px');
  var kpi=document.getElementById('kpiStrip');
  if(kpi && window.innerWidth>900){
    var kh=kpi.offsetHeight;
    var layout=document.querySelector('.layout');
    if(layout) layout.style.paddingTop=(nh+kh+28)+'px';
    var sb=document.getElementById('sidebar');
    if(sb){ sb.style.top=nh+'px'; sb.style.height='calc(100vh - '+nh+'px)'; }
    kpi.style.top=nh+'px';
  } else if(window.innerWidth<=900){
    var kpiEl=document.querySelector('.kpi-strip');
    if(kpiEl){ kpiEl.style.position='relative'; kpiEl.style.top='auto'; kpiEl.style.left='0'; kpiEl.style.right='0'; kpiEl.style.width='100%'; }
    var layout2=document.querySelector('.layout');
    if(layout2){ layout2.style.marginLeft='0'; layout2.style.paddingTop='0'; }
  }
}

function esc(s){return String(s==null?'':s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');}
function showToast(m){var e=document.getElementById('toast');e.textContent=m;e.classList.add('show');e.style.opacity='1';clearTimeout(e._t);e._t=setTimeout(()=>{e.style.opacity='0';},3200);}

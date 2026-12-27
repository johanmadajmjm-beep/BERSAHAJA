/* ================================================================
   ODDP DASHBOARD — SCORING RULES
   Formula : total nilai ÷ jumlah unique Nama pada filter aktif
   Klasifikasi : 0.0–0.9=Buruk | 1.0–1.9=Sedang | 2.0–3.0=Baik
   KOLOM NAMA DIDETEKSI OTOMATIS dari Excel (fleksibel)
   ================================================================ */

/* ── STATE ── */
let RAW = [];         // data dari GAS, sudah normalized
let _gasFetching = false;

/* ── SCORE HELPERS ── */
function avgByUniq(persons, field){
  const vals = persons.filter(r=>r[field]!=null).map(r=>+r[field]);
  return vals.length ? vals.reduce((a,b)=>a+b,0)/vals.length : null;
}
function catScore(v){
  if(v===null||v===undefined||isNaN(v))return null;
  const n=+v;
  if(n>=0&&n<1)return'Buruk';
  if(n>=1&&n<2)return'Cukup';
  if(n>=2&&n<2.6)return'Baik';
  if(n>=2.6&&n<=3)return'Sangat Baik';
  return null;
}
function catClass(cat){return cat==='Buruk'?'b-bad':cat==='Cukup'?'b-mid':cat==='Sangat Baik'?'b-excellent':'b-good';}
function sc(v){const c=catScore(v);return c==='Sangat Baik'?'#F59E0B':c==='Baik'?'#92610A':c==='Cukup'?'#6B7280':c==='Buruk'?'#DC2626':'#6B7280';}
function catBadge(v){const c=catScore(v);if(!c)return'';return'<span class="kpi-badge '+catClass(c)+'">'+c+'</span>';}
function _norm(v){return String(v==null?'':v).trim().toLowerCase().replace(/\s+/g,' ');}
function _ck(r){return _norm(r._nama)+'|'+_norm(r._kab)+'|'+_norm(r._desa)+'|'+_norm(r._pk);}
function uniqNama(data){const m={};[...data].sort((a,b)=>String(a._bulan)<String(b._bulan)?-1:1).forEach(r=>{if(r._nama&&String(r._nama).trim()!=='')m[_ck(r)]=r;});return Object.values(m);}
function avg(arr){arr=arr.filter(x=>x!=null);return arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;}
function safeEnc(s){return String(s||'').replace(/\\/g,'\\\\').replace(/'/g,"\\'");}

/* ── DATA & STATE ── */
const DCOLS=['#111827'];
const CH={};
Chart.defaults.color='#2C2C2C';Chart.defaults.borderColor='#E0E0E0';
Chart.defaults.font.family="'Inter',system-ui,sans-serif";Chart.defaults.font.size=10;

let tlMode='tahun';
let SEL={tl:new Set(),kab:new Set(),kec:new Set(),pk:new Set(),desa:new Set(),nama:new Set()};
let ALL={};
let bulanLabel={};

const KPI_DEFS=[
  {id:'adl',   lbl:'ADL',                field:'_adl',   ketField:'_ketADL',    icon:"<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px'><path d='m4 20 4-16'/><circle cx='16' cy='6' r='3'/><path d='m9 12 3-1 4 3 1 4'/></svg>",color:'#F59E0B',countId:'adlN'},
  {id:'peng',  lbl:'Kondisi Pengobatan', field:'_peng',  ketField:'_ketPeng',   icon:"<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px'><path d='m10.5 20.5 10-10a4.95 4.95 0 1 0-7-7l-10 10a4.95 4.95 0 1 0 7 7Z'/><path d='m8.5 8.5 7 7'/></svg>",color:'#111827',countId:'pengN'},
  {id:'sosial',lbl:'Kegiatan Sosial',    field:'_sosial',ketField:'_ketSosial', icon:"<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px'><path d='M11 14h2a2 2 0 0 0 2-2 2 2 0 0 0-2-2H9.8a2 2 0 0 0-1.4.6L5 14'/><path d='m7 20 1.5-1.5'/><path d='M17 14l3-3'/></svg>",color:'#111827',countId:'sosialN'},
  {id:'kom',   lbl:'Komunikasi',         field:'_kom',   ketField:'_ketKom',    icon:"<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px'><path d='M7.9 20A9 9 0 1 0 4 16.1L2 22Z'/></svg>",color:'#111827',countId:'komN'},
  {id:'prod',  lbl:'Aktivitas Produktif',field:'_prod',  ketField:'_ketProd',   icon:"<svg width='18' height='18' viewBox='0 0 24 24' fill='none' stroke='currentColor' stroke-width='2' stroke-linecap='round' stroke-linejoin='round' style='vertical-align:-3px'><path d='m14 7 6 6'/><path d='M4 20l7-7'/><path d='M14.3 4.8a3 3 0 0 0 4 4L14 13l-3-3Z'/></svg>",color:'#111827',countId:'prodN'},
];

/* ── EXCEL LOADER ── */
/* ── BULAN HELPERS (data sudah YYYY-MM dari GAS) ── */
const BULAN_ABBR=['','Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

/* Normalisasi bulan → "YYYY-MM".
   Tangani: "2025-07", ISO "2025-06-30T16:00:00.000Z" (Sheets auto-convert, WITA +8), Date, "2025-07-01" */
function normBulan(v){
  if(v===null||v===undefined||v==='')return '';
  var s=String(v).trim();
  var m=s.match(/^(\d{4})-(\d{2})$/);
  if(m)return m[1]+'-'+m[2];
if(/^\d{1,2}\/\d{4}$/.test(s)){var q=s.split('/');return q[1]+'-'+String(parseInt(q[0])).padStart(2,'0');}if(/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)){var w=s.split('/');return w[2]+'-'+String(parseInt(w[1])).padStart(2,'0');}  if(/^\d+(\.\d+)?$/.test(s)){var sn=parseFloat(s);if(sn>20000&&sn<80000){var ds=new Date(Date.UTC(1899,11,30)+Math.round(sn)*86400000);return ds.getUTCFullYear()+'-'+String(ds.getUTCMonth()+1).padStart(2,'0');}}
  // ISO datetime / tanggal penuh → koreksi ke WITA (+8) lalu ambil bulan
  if(/\d{4}-\d{2}-\d{2}/.test(s)){
    var d=new Date(s);
    if(!isNaN(d)){
      var local=new Date(d.getTime()+8*3600*1000);
      return local.getUTCFullYear()+'-'+String(local.getUTCMonth()+1).padStart(2,'0');
    }
  }
  return s;
}
function parseBulanKey(key){ // "2025-03" → {year:2025,month:3}
  var k=normBulan(key);
  var m=String(k).match(/^(\d{4})-(\d{2})$/);
  if(m)return{year:parseInt(m[1]),month:parseInt(m[2])};
  return null;
}
/* Normalisasi jenis kelamin → "L" / "P" */
function normJK(v){var s=String(v||'').trim().toUpperCase();if(s.charAt(0)==='L')return'L';if(s.charAt(0)==='P')return'P';return s;}
function bulanToLabel(key){
  const p=parseBulanKey(key);
  if(!p)return key;
  return BULAN_ABBR[p.month]+'-'+String(p.year).substring(2);
}
function bulanToTahun(key){const p=parseBulanKey(key);return p?String(p.year):'';}
function bulanToKuartalKey(key){const p=parseBulanKey(key);return p?String(p.year)+'0'+Math.ceil(p.month/3):'';}
function bulanToKuartalLabel(key){const p=parseBulanKey(key);return p?'Q'+Math.ceil(p.month/3)+'-'+String(p.year).substring(2):'';}
const numParse=v=>(v===''||v===null||v===undefined)?null:parseFloat(String(v).replace(',','.'));

/* ── GAS FETCH ── */
function fetchFromGAS(showMsg){
  if(_gasFetching)return;
  _gasFetching=true;
  const btn=document.getElementById('refreshBtn');
  if(btn){btn.textContent='⏳ Memuat...';btn.disabled=true;}

  gasFetchSWR('oddp', BERSAHAJA_TOKEN, function(data, meta){
    _gasFetching=false;
    if(btn){btn.textContent='🔄 Refresh Data';btn.disabled=false;}
    if(!data.success){
      if(data.error&&data.error.includes('login')){console.warn('Auth error:',data.error);return;}console.log('Logged out (redirect disabled for testing)');
      showToast('⚠️ '+data.error);
      return;
    }
    mapGASRows(data.rows||[]);
    if(showMsg!==false && !meta.fromCache)showToast('✅ Data ODDP dimuat: '+RAW.length+' baris');
  }, { onError: function(err){
    _gasFetching=false;
    if(btn){btn.textContent='🔄 Refresh Data';btn.disabled=false;}
    showToast('⚠️ Gagal terhubung ke server: '+err.message);
  }});
}

function refreshData(){fetchFromGAS(true);}

function mapGASRows(rows){
  // GAS rows sudah normalized (key = nama, kab, kec, ... adl, peng, dst)
  RAW=rows.map(r=>{
    const bulan=normBulan(r.bulan);
    return {
      _nama:      String(r.nama||'').trim(),
      _kab:       String(r.kab||'').trim(),
      _kec:       String(r.kec||'').trim(),
      _pk:        String(r.pk||'').trim(),
      _desa:      String(r.desa||'').trim(),
      _jk:        normJK(r.jk),
      _bulan:     bulan,
      _bulanLabel:bulanToLabel(bulan),
      _tahun:     bulanToTahun(bulan),
      _kuartalKey:bulanToKuartalKey(bulan),
      _kuartal:   bulanToKuartalLabel(bulan),
      _adl:       numParse(r.adl),
      _peng:      numParse(r.peng),
      _sosial:    numParse(r.sosial),
      _kom:       numParse(r.kom),
      _prod:      numParse(r.prod),
      _ketADL:    String(r.ket_adl||'').trim(),
      _ketPeng:   String(r.ket_peng||'').trim(),
      _ketSosial: String(r.ket_sosial||'').trim(),
      _ketKom:    String(r.ket_kom||'').trim(),
      _ketProd:   String(r.ket_prod||'').trim(),
      // field detail tambahan untuk modal (tidak dipakai logic skoring/chart yang sudah ada)
      _nik:        String(r.nik||'').trim(),
      _umur:       String(r.umur||'').trim(),
      _pekerjaan:  String(r.pekerjaan||'').trim(),
      _pendamping: String(r.pendamping||'').trim(),
      _kader:      String(r.kader||'').trim(),
      _diagnosa:   String(r.diagnosa||'').trim(),
      _status:     String(r.status||'').trim(),
      _bpjs:       String(r.bpjs||'').trim(),
      _kodeIR:     String(r.kode_ir||'').trim(),
      _statusKepulihan: String(r.status_kepulihan||'').trim(),
      _pihakTerlibat:   String(r.pihak_terlibat||'').trim(),
      _kunjunganFaskes: String(r.kunjungan_faskes||'').trim(),
      _nonFarmakologi:  String(r.non_farmakologi||'').trim(),
      _rekomendasi:     String(r.rekomendasi||'').trim(),
      _catatan:    String(r.catatan||'').trim(),
      // alias kompatibilitas
      Kabupaten:String(r.kab||'').trim(), Kecamatan:String(r.kec||'').trim(),
      Puskesmas:String(r.pk||'').trim(), Desa:String(r.desa||'').trim(),
      Nama:String(r.nama||'').trim(), jk:String(r.jk||'').trim(),
      bulan:bulan,
    };
  }).filter(r=>r._nama);
  initDashboard();
}

/* Auto-fetch saat halaman load */
window.addEventListener('DOMContentLoaded', function(){ fetchFromGAS(false); });

/* ── COMPUTE & FILTER ── */
function computeAll(){
  ALL.tahun=[...new Set(RAW.map(r=>r._tahun))].filter(Boolean).sort();
  // Kuartal: deduplicate label, sort by kuartalKey
  const qMap={};
  RAW.forEach(r=>{if(r._kuartal&&r._kuartalKey)qMap[r._kuartal]=r._kuartalKey;});
  ALL.kuartal=Object.keys(qMap).sort((a,b)=>qMap[a]<qMap[b]?-1:1);
  // Bulan: key YYYYMM sudah sortable
  ALL.bulan=[...new Set(RAW.map(r=>r._bulan))].filter(Boolean).sort();
  // bulanLabel: key → label pendek
  bulanLabel=Object.fromEntries(RAW.map(r=>[r._bulan,r._bulanLabel||r._bulan]));
  rebuildCascade(null);
}

function getFiltered(){
  return RAW.filter(r=>{
    const tlVal=tlMode==='tahun'?r._tahun:tlMode==='kuartal'?r._kuartal:r._bulan;
    if(SEL.tl.size>0&&!SEL.tl.has(tlVal))return false;
    if(SEL.kab.size>0&&!isAllSelected('kab')&&!SEL.kab.has(r._kab))return false;
    if(SEL.kec.size>0&&!isAllSelected('kec')&&!SEL.kec.has(r._kec))return false;
    if(SEL.pk.size>0&&!isAllSelected('pk')&&!SEL.pk.has(r._pk))return false;
    if(SEL.desa.size>0&&!isAllSelected('desa')&&!SEL.desa.has(r._desa))return false;
    if(SEL.nama.size>0&&!isAllSelected('nama')&&!SEL.nama.has(r._nama))return false;
    return true;
  });
}

/* CROSS-FILTER CASCADE: setiap dim di-filter berdasarkan SEL dim LAIN yang aktif
   Ini membuat slicer bi-directional: pilih kab → kec/desa/nama ter-filter,
   pilih nama → kab/kec/desa yang relevan ter-filter */
function rebuildCascade(changedDim){
  const dims=['kab','kec','pk','desa','nama'];
  const ifields={kab:'_kab',kec:'_kec',pk:'_pk',desa:'_desa',nama:'_nama'};
  
  dims.forEach(dim=>{
    // Untuk setiap dim, hitung nilai yg tersedia berdasarkan filter dim LAIN
    const ifield=ifields[dim];
    const filtered=RAW.filter(r=>{
      const tlVal=tlMode==='tahun'?r._tahun:tlMode==='kuartal'?r._kuartal:r._bulan;
      if(SEL.tl.size>0&&!SEL.tl.has(tlVal))return false;
      // Terapkan filter semua dim lain yg AKTIF (bukan dim ini sendiri)
      // "Aktif" = SEL[x].size > 0 dan tidak semua item (partial selection)
      if(dim!=='kab'  && SEL.kab.size>0  && !isAllSelected('kab')  && !SEL.kab.has(r._kab))  return false;
      if(dim!=='kec'  && SEL.kec.size>0  && !isAllSelected('kec')  && !SEL.kec.has(r._kec))  return false;
      if(dim!=='pk'   && SEL.pk.size>0   && !isAllSelected('pk')   && !SEL.pk.has(r._pk))    return false;
      if(dim!=='desa' && SEL.desa.size>0 && !isAllSelected('desa') && !SEL.desa.has(r._desa))return false;
      if(dim!=='nama' && SEL.nama.size>0 && !isAllSelected('nama') && !SEL.nama.has(r._nama))return false;
      return true;
    });
    ALL[dim]=[...new Set(filtered.map(r=>r[ifield]))].filter(Boolean).sort();
    // Jaga seleksi user: hapus nilai yg tidak ada lagi di ALL
    // Tapi jika changedDim===dim, jangan ubah SEL (user baru klik di sini)
    if(dim!==changedDim){
      SEL[dim]=new Set([...SEL[dim]].filter(v=>ALL[dim].includes(v)));
      // Jika tidak ada yg tersisa dipilih, tandai sebagai "semua" (size=0 berarti all)
      if(SEL[dim].size===0)SEL[dim]=new Set(); // kosong = tidak ada filter aktif
    }
  });
}

// Helper: apakah SEL[dim] mencakup semua ALL[dim] (= filter off)
function isAllSelected(dim){
  return SEL[dim].size===0||(ALL[dim]&&SEL[dim].size===ALL[dim].length&&ALL[dim].every(v=>SEL[dim].has(v)));
}

function getPeriods(){const b=tlMode==='tahun'?ALL.tahun:tlMode==='kuartal'?ALL.kuartal:ALL.bulan;return(b||[]).filter(x=>SEL.tl.has(x));}
function getPK(r){return tlMode==='tahun'?r._tahun:tlMode==='kuartal'?r._kuartal:r._bulan;}
function getPL(p){return tlMode==='bulan'?bulanLabel[p]||p:p;}

/* ── SIDEBAR ── */
function toggleSB(id){const el=document.getElementById(id);const chv=document.getElementById('chv-'+id);const open=chv.classList.contains('open');if(open){el.style.maxHeight=el.scrollHeight+'px';requestAnimationFrame(()=>el.style.maxHeight='0px');chv.classList.remove('open');}else{el.style.maxHeight=el.scrollHeight+'px';setTimeout(()=>el.style.maxHeight='none',260);chv.classList.add('open');}}
function toggleSec(id){const el=document.getElementById(id);const chv=document.getElementById('chv-'+id);if(chv.classList.contains('open')){el.style.maxHeight=el.scrollHeight+'px';requestAnimationFrame(()=>{el.style.maxHeight='0px';el.style.overflow='hidden';});chv.classList.remove('open');}else{el.style.maxHeight='none';el.style.overflow='';chv.classList.add('open');}}
function toggleAnSec(id){const el=document.getElementById(id);const chv=document.getElementById('ca-'+id);const open=chv.classList.contains('open');if(open){el.style.maxHeight=el.scrollHeight+'px';requestAnimationFrame(()=>el.style.maxHeight='0px');chv.classList.remove('open');}else{el.style.maxHeight=el.scrollHeight+'px';setTimeout(()=>{if(chv.classList.contains('open'))el.style.maxHeight='none';},260);chv.classList.add('open');}}
function toggleMobileSidebar(){document.getElementById('sidebar').classList.toggle('open');}

/* ── TIMELINE ── */
function setTL(mode){tlMode=mode;['tabTahun','tabKuartal','tabBulan'].forEach(id=>document.getElementById(id).classList.remove('active'));document.getElementById({tahun:'tabTahun',kuartal:'tabKuartal',bulan:'tabBulan'}[mode]).classList.add('active');const items=mode==='tahun'?ALL.tahun:mode==='kuartal'?ALL.kuartal:ALL.bulan;SEL.tl=new Set(items);buildTLList();render();}
function buildTLList(){const items=tlMode==='tahun'?ALL.tahun:tlMode==='kuartal'?ALL.kuartal:ALL.bulan;document.getElementById('tlList').innerHTML=(items||[]).map(it=>`<button class="fb ${SEL.tl.has(it)?'on':''}" onclick="toggleTL('${safeEnc(it)}',this)">📅 ${getPL(it)}</button>`).join('');}
function toggleTL(val,btn){if(SEL.tl.has(val)){if(SEL.tl.size>1){SEL.tl.delete(val);btn.classList.remove('on');}}else{SEL.tl.add(val);btn.classList.add('on');}render();}
function tlAll(){const items=tlMode==='tahun'?ALL.tahun:tlMode==='kuartal'?ALL.kuartal:ALL.bulan;SEL.tl=new Set(items);document.querySelectorAll('#tlList .fb').forEach(b=>b.classList.add('on'));render();}
function tlClear(){const items=tlMode==='tahun'?ALL.tahun:tlMode==='kuartal'?ALL.kuartal:ALL.bulan;if(items&&items.length){SEL.tl=new Set([items[items.length-1]]);document.querySelectorAll('#tlList .fb').forEach((b,i)=>b.classList.toggle('on',i===items.length-1));}render();}

/* ── DIMENSION LISTS ── */
function buildDimList(dim,elId){
  const el=document.getElementById(elId);if(!el)return;
  const allSelected=(SEL[dim].size===0); // size=0 → semua aktif
  el.innerHTML=(ALL[dim]||[]).map((v,i)=>`<button class="fb ${(allSelected||SEL[dim].has(v))?'on':''}" onclick="toggleDim('${dim}','${safeEnc(v)}',this)"><span class="fb-dot" style="background:${DCOLS[i%DCOLS.length]}"></span><span class="fb-nm">${v}</span></button>`).join('');
}
function toggleDim(dim,val,btn){
  // Toggle: kalau sebelumnya "semua" (size=0), pertama klik = pilih hanya val ini
  if(SEL[dim].size===0){
    // Beralih dari "semua" ke "hanya val ini"
    SEL[dim]=new Set([val]);
    // Update visual semua tombol di list: off dulu
    const listEl=document.getElementById({kab:'kabList',kec:'kecList',pk:'pkList',desa:'desaList',nama:'namaList'}[dim]);
    if(listEl)listEl.querySelectorAll('.fb').forEach(b=>b.classList.remove('on'));
    btn.classList.add('on');
  } else {
    if(SEL[dim].has(val)){
      SEL[dim].delete(val);
      btn.classList.remove('on');
      if(SEL[dim].size===0){SEL[dim]=new Set();} // kosong = semua
    } else {
      SEL[dim].add(val);
      btn.classList.add('on');
    }
  }
  rebuildCascade(dim);rebuildAllLists();render();
}
function slAll(dim){SEL[dim]=new Set();rebuildCascade(dim);rebuildAllLists();render();} // kosong = semua
function slClear(dim){
  // Pilih hanya item pertama
  if(ALL[dim]&&ALL[dim].length){SEL[dim]=new Set([ALL[dim][0]]);}
  rebuildCascade(dim);rebuildAllLists();render();
}
function buildNamaList(){
  const s=document.getElementById('namaSearch').value.toLowerCase();
  const el=document.getElementById('namaList');if(!el)return;
  const allSel=(SEL.nama.size===0);
  el.innerHTML=(ALL.nama||[]).filter(n=>!s||n.toLowerCase().includes(s)).map((n,i)=>`<div class="fb-row"><button class="fb ${(allSel||SEL.nama.has(n))?'on':''}" onclick="toggleDim('nama','${safeEnc(n)}',this)"><span class="fb-dot" style="background:${DCOLS[i%DCOLS.length]}"></span><span class="fb-nm">${n}</span></button><button class="fb-detail-btn" title="Lihat detail" onclick="openDetailModal('${safeEnc(n)}')">ⓘ</button></div>`).join('');
}

/* ── DETAIL MODAL PER-ORANG ── */
function openDetailModal(nama){
  const rows=RAW.filter(r=>r._nama===nama).sort((a,b)=>String(a._bulan)<String(b._bulan)?1:-1);
  if(!rows.length){showToast('Data tidak ditemukan');return;}
  const r=rows[0]; // data terbaru
  const fmt=v=>(v===null||v===undefined||v==='')?'<span style="color:var(--text4)">–</span>':v;
  const scoreRow=(lbl,val,ket)=>`<div class="dm-score-item"><div class="dm-score-lbl">${lbl}</div><div class="dm-score-val" style="color:${sc(val)}">${val!=null?val.toFixed ? val.toFixed(2) : val:'–'}</div><div class="dm-score-ket">${fmt(ket)}</div></div>`;
  const body=`
    <div class="dm-head">
      <div class="dm-avatar">${(r._nama||'?').charAt(0).toUpperCase()}</div>
      <div><div class="dm-name">${r._nama}</div><div class="dm-sub">${fmt(r._kab)} · ${fmt(r._kec)} · ${fmt(r._desa)} · ${fmt(r._pk)}</div></div>
    </div>
    <div class="dm-grid">
      <div class="dm-field"><div class="dm-field-lbl">NIK</div><div class="dm-field-val">${fmt(r._nik)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Jenis Kelamin</div><div class="dm-field-val">${fmt(r._jk)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Umur</div><div class="dm-field-val">${fmt(r._umur)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Pekerjaan</div><div class="dm-field-val">${fmt(r._pekerjaan)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Diagnosa</div><div class="dm-field-val">${fmt(r._diagnosa)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Status</div><div class="dm-field-val">${fmt(r._status)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">BPJS</div><div class="dm-field-val">${fmt(r._bpjs)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Kode IR</div><div class="dm-field-val">${fmt(r._kodeIR)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Pendamping</div><div class="dm-field-val">${fmt(r._pendamping)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Kader</div><div class="dm-field-val">${fmt(r._kader)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Status Kepulihan</div><div class="dm-field-val">${fmt(r._statusKepulihan)}</div></div>
      <div class="dm-field"><div class="dm-field-lbl">Kunjungan Faskes</div><div class="dm-field-val">${fmt(r._kunjunganFaskes)}</div></div>
      <div class="dm-field dm-field-wide"><div class="dm-field-lbl">Pihak Terlibat</div><div class="dm-field-val">${fmt(r._pihakTerlibat)}</div></div>
      <div class="dm-field dm-field-wide"><div class="dm-field-lbl">Terapi Non-Farmakologi</div><div class="dm-field-val">${fmt(r._nonFarmakologi)}</div></div>
      <div class="dm-field dm-field-wide"><div class="dm-field-lbl">Rekomendasi</div><div class="dm-field-val">${fmt(r._rekomendasi)}</div></div>
      <div class="dm-field dm-field-wide"><div class="dm-field-lbl">Catatan</div><div class="dm-field-val">${fmt(r._catatan)}</div></div>
    </div>
    <div class="dm-section-ttl">Skor Terakhir (${fmt(r._bulanLabel)})</div>
    <div class="dm-score-grid">
      ${scoreRow('ADL',r._adl,r._ketADL)}
      ${scoreRow('Kondisi Pengobatan',r._peng,r._ketPeng)}
      ${scoreRow('Kegiatan Sosial',r._sosial,r._ketSosial)}
      ${scoreRow('Komunikasi',r._kom,r._ketKom)}
      ${scoreRow('Aktivitas Produktif',r._prod,r._ketProd)}
    </div>
    ${rows.length>1?`<div class="dm-section-ttl">Riwayat Kunjungan (${rows.length} bulan)</div><div class="tbl-wrap"><table><thead><tr><th>Bulan</th><th>ADL</th><th>Pengobatan</th><th>Sosial</th><th>Komunikasi</th><th>Produktif</th></tr></thead><tbody>${rows.map(h=>`<tr><td>${fmt(h._bulanLabel)}</td><td>${h._adl!=null?h._adl:'–'}</td><td>${h._peng!=null?h._peng:'–'}</td><td>${h._sosial!=null?h._sosial:'–'}</td><td>${h._kom!=null?h._kom:'–'}</td><td>${h._prod!=null?h._prod:'–'}</td></tr>`).join('')}</tbody></table></div>`:''}
  `;
  document.getElementById('detailModalBody').innerHTML=body;
  document.getElementById('detailModal').classList.add('show');
}
function closeDetailModal(){document.getElementById('detailModal').classList.remove('show');}
document.getElementById('detailModal').addEventListener('click',function(e){if(e.target===this)closeDetailModal();});
function rebuildAllLists(){buildDimList('kab','kabList');buildDimList('kec','kecList');buildDimList('pk','pkList');buildDimList('desa','desaList');buildNamaList();buildTLList();}

/* ── KPI RENDER ── */
function renderKPI(data){
  const uniq=uniqNama(data);
  const ranges=[
    {cat:'Sangat Baik', cls:'b-excellent', icon:"<svg width='11' height='11' viewBox='0 0 24 24' style='vertical-align:-1px'><circle cx='12' cy='12' r='9' fill='#F59E0B'/></svg>", label:'Sangat Baik (2.6–3.0)'},
    {cat:'Baik', cls:'b-good', icon:"<svg width='11' height='11' viewBox='0 0 24 24' style='vertical-align:-1px'><circle cx='12' cy='12' r='9' fill='#92610A'/></svg>", label:'Baik (2.0–2.5)'},
    {cat:'Cukup', cls:'b-mid', icon:"<svg width='11' height='11' viewBox='0 0 24 24' style='vertical-align:-1px'><circle cx='12' cy='12' r='9' fill='#6B7280'/></svg>", label:'Cukup (1.0–1.9)'},
    {cat:'Buruk', cls:'b-bad', icon:"<svg width='11' height='11' viewBox='0 0 24 24' style='vertical-align:-1px'><circle cx='12' cy='12' r='9' fill='#DC2626'/></svg>", label:'Buruk (0.0–0.9)'}
  ];
  document.getElementById('kpiGrid').innerHTML=KPI_DEFS.map(k=>{
    const v=avgByUniq(uniq,k.field);
    const buckets=Object.fromEntries(ranges.map(r=>[r.cat, uniq.filter(x=>x[k.field]!=null&&catScore(x[k.field])===r.cat)]));
    const mkEnc=arr=>encodeURIComponent(JSON.stringify(arr.map(r=>({nama:r._nama,desa:r._desa,ket:String(r[k.ketField]||'')}))));
    return`<div class="kpi-card" style="--kc:${k.color}">
      <div class="kpi-icon">${k.icon}</div><div class="kpi-lbl">${k.lbl}</div>
      <div class="kpi-val" style="color:${sc(v)}">${v!==null?v.toFixed(2):'–'}</div>
      ${catBadge(v)}
      <div class="kpi-dist">
        ${ranges.map(r=>`<button class="kpi-dist-btn ${r.cls}" onclick="showPopupEnc('${r.cat} – ${k.lbl}','${mkEnc(buckets[r.cat])}','ODDP')">${r.icon} ${buckets[r.cat].length}</button>`).join('')}
      </div></div>`;
  }).join('');
}


/* ── POPUP ── */
function showPopup(title,items,label){document.getElementById('popupTitle').textContent=title;document.getElementById('popupSub').textContent=items.length+' '+(label||'ODDP');document.getElementById('popupList').innerHTML=items.map((it,i)=>`<div class="popup-item"><span class="popup-num">${i+1}</span><div><div class="popup-name">${it.nama}</div><div class="popup-info">${it.desa||''}${it.ket?' · '+String(it.ket).substring(0,90)+(String(it.ket).length>90?'…':''):''}</div></div></div>`).join('');document.getElementById('popup').classList.add('show');}
function showPopupEnc(title,enc,label){let items=[];try{items=JSON.parse(decodeURIComponent(enc||'%5B%5D'));}catch(e){}showPopup(title,items,label);}
function closePopup(){document.getElementById('popup').classList.remove('show');}
document.getElementById('popup').addEventListener('click',function(e){if(e.target===this)closePopup();});

/* ── TREND CHART ── */
function renderTrend(cid,data,field,color){
  if(CH[cid])CH[cid].destroy();
  const periods=getPeriods();
  const pts=periods.map(p=>{const sub=data.filter(r=>getPK(r)===p);const u=uniqNama(sub);const v=avgByUniq(u,field);return v!==null?parseFloat(v.toFixed(2)):null;});
  const el=document.getElementById(cid);if(!el)return;
  CH[cid]=new Chart(el,{type:'line',data:{labels:periods.map(getPL),datasets:[{data:pts,borderColor:color,backgroundColor:color+'18',borderWidth:2.5,pointBackgroundColor:pts.map(v=>v===null?'transparent':sc(v)),pointBorderColor:'#FFFFFF',pointBorderWidth:2,pointRadius:5,pointHoverRadius:7,fill:true,tension:0.35,spanGaps:true}]},options:{responsive:true,maintainAspectRatio:false,layout:{padding:{top:18,right:8}},plugins:{legend:{display:false},tooltip:{backgroundColor:'#111827',borderColor:'#F59E0B',borderWidth:1,titleColor:'#FFFFFF',bodyColor:'#E5E7EB',callbacks:{label:c=>' Skor: '+c.raw,afterLabel:c=>{const v=c.raw;return v===null?'':' '+(catScore(v)||'–');}}}},scales:{x:{grid:{color:'#E5E7EB'},ticks:{color:'#6B7280',font:{size:9},maxRotation:45}},y:{min:0,suggestedMax:3,grace:'12%',grid:{color:'#E5E7EB'},ticks:{color:'#6B7280',stepSize:0.5,callback:v=>v>3?'':v.toFixed(1)}}},animation:{onComplete(){const chart=this,ctx=chart.ctx;ctx.save();ctx.font='bold 9px Inter';ctx.textAlign='center';ctx.textBaseline='bottom';chart.data.datasets.forEach((ds,di)=>{chart.getDatasetMeta(di).data.forEach((pt,i)=>{const val=ds.data[i];if(val===null||val===undefined)return;const v=parseFloat(val);ctx.fillStyle=sc(v);const yText=pt.y<18?pt.y+14:pt.y-7;ctx.textBaseline=pt.y<18?'top':'bottom';ctx.fillText(v.toFixed(1),pt.x,yText);});});ctx.restore();}}}});
}

/* ── GENDER CHARTS ── */
const G_OPT={responsive:true,maintainAspectRatio:false,plugins:{legend:{labels:{boxWidth:8,font:{size:9},color:'#374151'}}},scales:{x:{grid:{display:false},ticks:{font:{size:8},maxRotation:45,color:'#6B7280'}},y:{grid:{color:'#E5E7EB'},ticks:{color:'#6B7280',font:{size:9}}}}};
function gCnt(data,gFn,groups,jk){return groups.map(g=>{const m={};data.filter(r=>gFn(r)===g&&r._jk===jk).forEach(r=>r._nama&&(m[_ck(r)]=1));return Object.keys(m).length;});}
function mkGDS(labels,L,P){return{labels,datasets:[{label:'L',data:L,backgroundColor:'rgba(17,24,39,0.85)',borderColor:'#111827',borderWidth:1,borderRadius:3},{label:'P',data:P,backgroundColor:'rgba(245,158,11,0.85)',borderColor:'#F59E0B',borderWidth:1,borderRadius:3}]};}
function renderGender(data){
  const p=getPeriods();
  ['gBulan','gDesa','gPK'].forEach(id=>{if(CH[id])CH[id].destroy();});
  const el1=document.getElementById('gBulan'),el2=document.getElementById('gDesa'),el3=document.getElementById('gPK');
  if(el1)CH.gBulan=new Chart(el1,{type:'bar',data:mkGDS(p.map(getPL),gCnt(data,r=>getPK(r),p,'L'),gCnt(data,r=>getPK(r),p,'P')),options:G_OPT});
  // Gunakan desa & pk yg ADA di data terfilter (bukan dari SEL yg bisa kosong=semua)
  const dl=[...new Set(data.map(r=>r._desa))].filter(Boolean).sort();
  if(el2)CH.gDesa=new Chart(el2,{type:'bar',data:mkGDS(dl,gCnt(data,r=>r._desa,dl,'L'),gCnt(data,r=>r._desa,dl,'P')),options:G_OPT});
  const pl=[...new Set(data.map(r=>r._pk))].filter(Boolean).sort();
  if(el3)CH.gPK=new Chart(el3,{type:'bar',data:mkGDS(pl,gCnt(data,r=>r._pk,pl,'L'),gCnt(data,r=>r._pk,pl,'P')),options:G_OPT});
}

/* ── NARASI AKURAT ── */
function buildNarasi(data,ketField,scoreField,countElemId){
  const m={};[...data].sort((a,b)=>String(a._bulan)<String(b._bulan)?-1:1).forEach(r=>{if(r._nama&&String(r._nama).trim()!=='')m[_ck(r)]=r;});
  const uniq=Object.values(m),n=uniq.length;
  if(countElemId)document.getElementById(countElemId).textContent=n;
  if(!n)return'<em style="color:var(--text3)">Tidak ada data pada filter ini.</em>';
  const withVal=uniq.filter(r=>r[scoreField]!=null);
  const sSangat=withVal.filter(r=>catScore(r[scoreField])==='Sangat Baik');
  const sBaik=withVal.filter(r=>catScore(r[scoreField])==='Baik');
  const sCukup=withVal.filter(r=>catScore(r[scoreField])==='Cukup');
  const sBuruk=withVal.filter(r=>catScore(r[scoreField])==='Buruk');
  const avgSkor=avgByUniq(uniq,scoreField);
  function anSec(color,icon,lbl,body){const sid='an-'+Math.random().toString(36).slice(2,7);return`<div class="an-sec"><div class="an-hd" onclick="toggleAnSec('${sid}')"><span class="an-hd-txt" style="color:${color}">${icon} ${lbl}</span><span class="an-chv open" id="ca-${sid}">▼</span></div><div class="an-bw" id="${sid}"><div class="an-bi">${body}</div></div></div>`;}
  const mkEnc=arr=>encodeURIComponent(JSON.stringify(arr.map(r=>({nama:r._nama,desa:r._desa||'',ket:String(r[ketField]||'')}))));
  return anSec('var(--accent)','📊','Kondisi Saat Ini',`
    <div class="an-stat-row">
      <div class="an-stat" onclick="showPopupEnc('Sangat Baik','${mkEnc(sSangat)}','ODDP')"><div class="an-stat-num" style="color:#F59E0B">${sSangat.length}</div><div class="an-stat-lbl">Sangat Baik (2.6–3.0)</div><div class="an-stat-tip">👆 lihat nama</div></div>
      <div class="an-stat" onclick="showPopupEnc('Baik','${mkEnc(sBaik)}','ODDP')"><div class="an-stat-num" style="color:#92610A">${sBaik.length}</div><div class="an-stat-lbl">Baik (2.0–2.5)</div><div class="an-stat-tip">👆 lihat nama</div></div>
      <div class="an-stat" onclick="showPopupEnc('Cukup','${mkEnc(sCukup)}','ODDP')"><div class="an-stat-num" style="color:#6B7280">${sCukup.length}</div><div class="an-stat-lbl">Cukup (1.0–1.9)</div><div class="an-stat-tip">👆 lihat nama</div></div>
      <div class="an-stat" onclick="showPopupEnc('Buruk','${mkEnc(sBuruk)}','ODDP')"><div class="an-stat-num" style="color:#DC2626">${sBuruk.length}</div><div class="an-stat-lbl">Buruk (0.0–0.9)</div><div class="an-stat-tip">👆 lihat nama</div></div>
      <div class="an-stat"><div class="an-stat-num" style="color:${sc(avgSkor)}">${avgSkor!==null?avgSkor.toFixed(2):'–'}</div><div class="an-stat-lbl">Rata-rata</div></div>
    </div>
  `);
}


/* ── TABLE ── */
function renderTable(data){
  document.getElementById('tblHead').innerHTML='<th>#</th><th>Kabupaten</th><th>Kecamatan</th><th>Puskesmas</th><th>Desa</th><th>ODDP</th><th>ADL</th><th>Pengobatan</th><th>Keg.Sosial</th><th>Komunikasi</th><th>Akt.Produktif</th><th>Rata-rata</th><th>Status</th>';
  const groups={};data.forEach(r=>{const k=`${r._kab}||${r._kec}||${r._pk}||${r._desa}`;if(!groups[k])groups[k]={kab:r._kab,kec:r._kec,pk:r._pk,desa:r._desa,rows:[]};groups[k].rows.push(r);});
  const rows=Object.values(groups).map(g=>{const u=uniqNama(g.rows);const adl=avgByUniq(u,'_adl'),peng=avgByUniq(u,'_peng'),sosial=avgByUniq(u,'_sosial'),kom=avgByUniq(u,'_kom'),prod=avgByUniq(u,'_prod');const vals=[adl,peng,sosial,kom,prod].filter(x=>x!==null);const ov=vals.length?vals.reduce((a,b)=>a+b,0)/vals.length:null;return{...g,u:u.length,adl,peng,sosial,kom,prod,ov};}).sort((a,b)=>(b.ov||0)-(a.ov||0));
  const bar=v=>v===null?'–':`<div class="sbar"><div class="sbar-bg"><div class="sbar-fg" style="width:${(v/3*100).toFixed(0)}%;background:${sc(v)}"></div></div><span style="color:${sc(v)};font-size:9px">${v.toFixed(2)}</span></div>`;
  document.getElementById('tblBody').innerHTML=rows.map((r,i)=>`<tr><td style="color:var(--text3)">${i+1}</td><td>${r.kab}</td><td>${r.kec}</td><td>${r.pk}</td><td style="font-weight:600;color:var(--accent)">${r.desa}</td><td style="font-weight:600">${r.u}</td>${[r.adl,r.peng,r.sosial,r.kom,r.prod].map(v=>`<td>${bar(v)}</td>`).join('')}<td style="font-weight:700;color:${sc(r.ov)}">${r.ov!==null?r.ov.toFixed(2):'–'}</td><td>${r.ov!==null?`<span class="kpi-badge ${catClass(catScore(r.ov))}">${catScore(r.ov)}</span>`:''}</td></tr>`).join('');
}

/* ── RENDER ── */
function render(){
  const data=getFiltered();
  renderKPI(data);
  KPI_DEFS.forEach(k=>renderTrend(k.id+'Chart',data,k.field,k.color));
  document.getElementById('analysisADL').innerHTML    =buildNarasi(data,'_ketADL',   '_adl',   'adlN');
  document.getElementById('analysisPeng').innerHTML   =buildNarasi(data,'_ketPeng',  '_peng',  'pengN');
  document.getElementById('analysisSosial').innerHTML =buildNarasi(data,'_ketSosial','_sosial','sosialN');
  document.getElementById('analysisKom').innerHTML    =buildNarasi(data,'_ketKom',   '_kom',   'komN');
  document.getElementById('analysisProd').innerHTML   =buildNarasi(data,'_ketProd',  '_prod',  'prodN');
  renderGender(data);
  renderTable(data);
  updateHeights();
  // Panggil ulang setelah DOM selesai agar KPI strip height akurat
  requestAnimationFrame(updateHeights);
}


/* ══════════════════════════════════════════════════════
   AI LOKAL — ODDP TANPA API KEY
   ══════════════════════════════════════════════════════ */
const KPI_MAP_ODDP = {
  adl:    {field:'_adl',   ketFields:['_ketADL'],   label:'ADL',                domId:'analysisADL',   countId:'adlN'},
  peng:   {field:'_peng',  ketFields:['_ketPeng'],  label:'Kondisi Pengobatan', domId:'analysisPeng',  countId:'pengN'},
  sosial: {field:'_sosial',ketFields:['_ketSosial'],label:'Kegiatan Sosial',    domId:'analysisSosial',countId:'sosialN'},
  kom:    {field:'_kom',   ketFields:['_ketKom'],   label:'Komunikasi',         domId:'analysisKom',   countId:'komN'},
  prod:   {field:'_prod',  ketFields:['_ketProd'],  label:'Aktivitas Produktif',domId:'analysisProd',  countId:'prodN'},
};

function escapeHTML(v){return String(v??'').replace(/[&<>"]/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m]));}
function cleanText(v){return String(v??'').replace(/<[^>]+>/g,' ').replace(/\s+/g,' ').trim();}
function scorePhrase(cat){return cat==='Sangat Baik'?'sangat baik dan perlu dipertahankan':cat==='Baik'?'baik dengan ruang penguatan pada kasus tertentu':cat==='Cukup'?'cukup dan masih membutuhkan pendampingan lebih konsisten':'buruk sehingga membutuhkan perhatian prioritas';}
function pct(n,d){return d?Math.round(n/d*100):0;}
function latestRows(data){const ps=getPeriods();const last=ps[ps.length-1];return last?data.filter(r=>getPK(r)===last):data;}
function groupUniqueCount(rows,field){const g={};rows.forEach(r=>{const key=r[field]||'Tidak terisi';if(!g[key])g[key]=new Set();if(r._nama)g[key].add(_ck(r));});return Object.entries(g).map(([k,set])=>({key:k,n:set.size})).sort((a,b)=>b.n-a.n||a.key.localeCompare(b.key));}
function avgByGroup(rows,groupField,scoreField){const g={};rows.forEach(r=>{const key=r[groupField]||'Tidak terisi';if(!g[key])g[key]=[];if(r[scoreField]!=null)g[key].push(+r[scoreField]);});return Object.entries(g).map(([key,arr])=>{const avg=arr.length?arr.reduce((a,b)=>a+b,0)/arr.length:null;return{key,avg,n:arr.length,cat:catScore(avg)}}).sort((a,b)=>(b.avg??-1)-(a.avg??-1));}
function tableRows(items,cols){return items.map(it=>'<tr>'+cols.map(c=>`<td${c.align==='right'?' style="text-align:right;font-weight:700"':''}>${escapeHTML(c.val(it))}</td>`).join('')+'</tr>').join('');}
function getKeywordSignals(text){
  const t=text.toLowerCase();
  const pos=['rutin','membaik','mandiri','aktif','dukungan','patuh','teratur','stabil','produktif','komunikasi','bersih','mampu','hadir','kontrol','obat','semangat','kooperatif','responsif','konsisten','meningkat','rajin','terlibat','berpartisipasi','pulih','mendukung','taat','disiplin'];
  const neg=['tidak','belum','kurang','menolak','kambuh','marah','pasif','lemah','sulit','beban','stres','lupa','putus','isolasi','ketergantungan','menghindari','apatis','agresif','gelisah','curiga','menarik diri','tidak mau','menolak obat','drop out','absen','tidak hadir'];
  return {pos:pos.filter(k=>t.includes(k)),neg:neg.filter(k=>t.includes(k))};
}
function narrativeHTML(kpi,total,avg,notesText,entity){
  const cat=catScore(avg)||'Tidak tersedia';
  const sig=getKeywordSignals(notesText);

  // Konteks naratif spesifik per indikator ODDP
  const KONTEKS={
    'ADL':{
      pos_extra:'Kemampuan menjalani rutinitas harian seperti mandi, berpakaian, dan makan secara mandiri merupakan penanda pemulihan fungsional yang kuat.',
      neg_extra:'Ketergantungan dalam aktivitas dasar sehari-hari berisiko meningkatkan beban caregiver dan memperlambat reintegrasi sosial ODDP.',
      rekom_baik:'Pertahankan rutinitas harian yang terstruktur dan libatkan ODDP dalam kegiatan rumah tangga sederhana untuk memperkuat kemandirian.',
      rekom_buruk:'Intervensi okupasional terstruktur perlu diprioritaskan: jadwalkan latihan ADL harian bersama caregiver dengan panduan teknis dari fasilitator.'
    },
    'Kondisi Pengobatan':{
      pos_extra:'Kepatuhan minum obat secara teratur merupakan penentu utama stabilitas kondisi mental dan mencegah episode kekambuhan.',
      neg_extra:'Putus obat atau ketidakpatuhan pengobatan adalah faktor risiko tertinggi kekambuhan psikotik yang dapat memerlukan hospitalisasi.',
      rekom_baik:'Pertahankan sistem pengingat obat dan pastikan stok obat tidak terputus melalui koordinasi aktif dengan puskesmas setempat.',
      rekom_buruk:'Lakukan pendekatan intensif door-to-door untuk ODDP yang putus obat dan libatkan tokoh keluarga/masyarakat sebagai pendukung kepatuhan.'
    },
    'Kegiatan Sosial':{
      pos_extra:'Keterlibatan dalam kegiatan sosial komunitas memperkuat jaringan dukungan dan mengurangi stigma yang dialami ODDP di lingkungannya.',
      neg_extra:'Isolasi sosial yang berkepanjangan memperparah gejala depresi dan memperlambat pemulihan kapasitas sosial ODDP.',
      rekom_baik:'Dorong partisipasi dalam kelompok pendukung sebaya dan kegiatan komunitas yang inklusif untuk memperluas jaringan sosial positif.',
      rekom_buruk:'Identifikasi hambatan partisipasi sosial (stigma, transportasi, kondisi fisik) dan rancang intervensi yang disesuaikan dengan konteks lokal.'
    },
    'Komunikasi':{
      pos_extra:'Kemampuan komunikasi yang baik mencerminkan stabilitas kognitif dan emosional, serta memudahkan koordinasi antara ODDP, keluarga, dan petugas.',
      neg_extra:'Hambatan komunikasi dapat menyulitkan deteksi dini gejala dan mengurangi efektivitas sesi pendampingan psikososial.',
      rekom_baik:'Tingkatkan kualitas komunikasi melalui kegiatan ekspresi diri seperti diskusi kelompok, seni terapi, atau pelatihan keterampilan sosial dasar.',
      rekom_buruk:'Gunakan pendekatan komunikasi alternatif (gambar, simbol, isyarat) dan latih keluarga untuk menjadi jembatan komunikasi yang efektif.'
    },
    'Aktivitas Produktif':{
      pos_extra:'Keterlibatan dalam aktivitas produktif—baik ekonomi maupun non-ekonomi—berkontribusi pada rasa tujuan hidup dan harga diri ODDP.',
      neg_extra:'Kurangnya aktivitas produktif meningkatkan risiko stagnasi pemulihan dan ketergantungan jangka panjang pada sistem dukungan eksternal.',
      rekom_baik:'Kembangkan peluang livelihood sesuai kapasitas lokal: pertanian skala kecil, kerajinan tangan, atau usaha mikro berbasis komunitas.',
      rekom_buruk:'Mulai dari aktivitas produktif ringan dan terstruktur yang sesuai kemampuan, dengan target bertahap dan penghargaan atas setiap kemajuan.'
    }
  };
  const ctx=KONTEKS[kpi.label]||{pos_extra:'',neg_extra:'',rekom_baik:'',rekom_buruk:''};

  // Bangun narasi dari data nyata
  const data=getFiltered();
  const uniq=uniqNama(data);
  const sSangat=uniq.filter(r=>r[kpi.field]!=null&&catScore(r[kpi.field])==='Sangat Baik');
  const sBaik=uniq.filter(r=>r[kpi.field]!=null&&catScore(r[kpi.field])==='Baik');
  const sCukup=uniq.filter(r=>r[kpi.field]!=null&&catScore(r[kpi.field])==='Cukup');
  const sBuruk=uniq.filter(r=>r[kpi.field]!=null&&catScore(r[kpi.field])==='Buruk');

  // Contoh nyata dari database
  function contohDari(arr,n=2){
    return arr.slice(0,n).map(r=>{
      const ket=(kpi.ketFields&&kpi.ketFields[0])?r[kpi.ketFields[0]]||'':'';
      return `<em>"${r._nama}${r._desa?' ('+r._desa+')':''}"</em>${ket?' — '+String(ket).substring(0,80)+(String(ket).length>80?'…':''):''}`;
    }).join('; ');
  }

  // Tren periode
  const periods=getPeriods();
  let trendNarasi='';
  if(periods.length>=2){
    const ps=[];
    periods.forEach(p=>{const sub=data.filter(r=>getPK(r)===p);const u=uniqNama(sub);const v=avgByUniq(u,kpi.field);if(v!==null)ps.push({p,v});});
    if(ps.length>=2){
      const first=ps[0],last=ps[ps.length-1],d=last.v-first.v;
      const arah=d>0.3?'meningkat signifikan (+'+(d).toFixed(2)+')':d>0.05?'meningkat ('+(d).toFixed(2)+')':d<-0.3?'menurun signifikan ('+(d).toFixed(2)+')':d<-0.05?'menurun ('+(d).toFixed(2)+')':'stabil';
      const best=ps.reduce((a,b)=>b.v>a.v?b:a);
      const worst=ps.reduce((a,b)=>b.v<a.v?b:a);
      trendNarasi=`Selama periode pemantauan, rata-rata skor <strong>${arah}</strong> dari <strong>${first.v.toFixed(2)}</strong> (${getPL(first.p)}) menjadi <strong>${last.v.toFixed(2)}</strong> (${getPL(last.p)}). Capaian terbaik tercatat pada <strong>${getPL(best.p)}</strong> (${best.v.toFixed(2)}) dan terendah pada <strong>${getPL(worst.p)}</strong> (${worst.v.toFixed(2)}).`;
    }
  }

  // Distribusi wilayah terbaik & terburuk
  let wilayahNarasi='';
  const byDesa=avgByGroup(data,'_desa',kpi.field);
  if(byDesa.length>=2){
    const top=byDesa[0],bot=byDesa[byDesa.length-1];
    wilayahNarasi=`Desa dengan capaian tertinggi adalah <strong>${top.key}</strong> (${top.avg!==null?top.avg.toFixed(2):'–'}, ${top.cat||'–'}), sementara <strong>${bot.key}</strong> membutuhkan perhatian lebih (${bot.avg!==null?bot.avg.toFixed(2):'–'}, ${bot.cat||'–'}).`;
  }

  // Faktor dari catatan lapangan
  const pendFak=sig.pos.length?`Catatan lapangan menunjukkan sejumlah faktor positif yang berkontribusi pada capaian ini, antara lain: <strong>${sig.pos.slice(0,5).join(', ')}</strong>.`:'';
  const hambFak=sig.neg.length?`Namun demikian, catatan lapangan juga mengungkap tantangan yang masih perlu diatasi, di antaranya: <strong>${sig.neg.slice(0,5).join(', ')}</strong>.`:'';

  // Contoh kasus dari data
  const contohBaik=sSangat.length||sBaik.length?contohDari([...sSangat,...sBaik]):'';
  const contohBuruk=sBuruk.length||sCukup.length?contohDari([...sBuruk,...sCukup]):'';

  // Rekomendasi kontekstual
  const rekom=(cat==='Buruk'||cat==='Cukup')?ctx.rekom_buruk:ctx.rekom_baik;

  return `<div class="ai-narasi">
    <div class="ai-narasi-badge">✨ Analisis AI — ${kpi.label}</div>

    <div style="margin-bottom:12px">
      <div style="font-size:11px;font-weight:700;color:var(--text);margin-bottom:6px">📊 Gambaran Umum</div>
      <div style="font-size:12px;color:var(--text2);line-height:1.9">
        Dari <strong>${total}</strong> ODDP yang terpantau, indikator <strong>${kpi.label}</strong> berada pada kategori <strong style="color:${sc(avg)}">${cat}</strong> dengan rata-rata skor <strong>${avg!==null?avg.toFixed(2):'–'}</strong>.
        Distribusi: <strong style="color:#F59E0B">${sSangat.length} Sangat Baik</strong> · <strong style="color:#92610A">${sBaik.length} Baik</strong> · <strong style="color:#6B7280">${sCukup.length} Cukup</strong> · <strong style="color:#DC2626">${sBuruk.length} Buruk</strong>.
        ${ctx.pos_extra}
      </div>
    </div>

    ${trendNarasi?`<div style="margin-bottom:12px">
      <div style="font-size:11px;font-weight:700;color:var(--text);margin-bottom:6px">📈 Dinamika Tren</div>
      <div style="font-size:12px;color:var(--text2);line-height:1.9">${trendNarasi} ${wilayahNarasi}</div>
    </div>`:''}

    ${(pendFak||hambFak)?`<div style="margin-bottom:12px">
      <div style="font-size:11px;font-weight:700;color:var(--text);margin-bottom:6px">🔍 Faktor Lapangan</div>
      <div style="font-size:12px;color:var(--text2);line-height:1.9">${pendFak} ${hambFak} ${pendFak||hambFak?ctx.neg_extra:''}</div>
    </div>`:''}

    ${contohBaik?`<div style="margin-bottom:12px">
      <div style="font-size:11px;font-weight:700;color:#92610A;margin-bottom:6px">✅ Contoh Kasus Positif</div>
      <div style="font-size:11.5px;color:var(--text2);line-height:1.85;background:rgba(16,185,129,.06);border-left:3px solid rgba(16,185,129,.4);padding:8px 10px;border-radius:0 6px 6px 0">${contohBaik}</div>
    </div>`:''}

    ${contohBuruk?`<div style="margin-bottom:12px">
      <div style="font-size:11px;font-weight:700;color:#DC2626;margin-bottom:6px">⚠️ Kasus yang Memerlukan Perhatian</div>
      <div style="font-size:11.5px;color:var(--text2);line-height:1.85;background:rgba(244,63,94,.06);border-left:3px solid rgba(244,63,94,.4);padding:8px 10px;border-radius:0 6px 6px 0">${contohBuruk}</div>
    </div>`:''}

    <div>
      <div style="font-size:11px;font-weight:700;color:var(--accent3);margin-bottom:6px">🔧 Rekomendasi Tindak Lanjut</div>
      <div style="font-size:12px;color:var(--text2);line-height:1.9">${rekom}</div>
    </div>
  </div>`;
}
function collectNotes(rows,ketFields){return rows.map(r=>ketFields.map(f=>r[f]).filter(Boolean).join(' ')).filter(t=>String(t).trim().length>3).join(' ');}
function reportTable(title,head,body,note){return `<h2>${title}</h2>${note?`<p class="note">${escapeHTML(note)}</p>`:''}<table><thead>${head}</thead><tbody>${body||'<tr><td colspan="6">Tidak ada data.</td></tr>'}</tbody></table>`;}

function generateODDPIndicator(kpi){const data=getFiltered();const uniq=uniqNama(data);const total=uniq.filter(r=>r[kpi.field]!=null).length;const avg=avgByUniq(uniq,kpi.field);const notes=collectNotes(uniq,kpi.ketFields);const el=document.getElementById(kpi.domId);if(el){const kondisiSaatIni=buildNarasi(data,kpi.ketFields[0],kpi.field,kpi.countId);el.innerHTML=kondisiSaatIni+narrativeHTML(kpi,total,avg,notes,'ODDP');}}
function generateAllODDPAnalysis(show=true){if(!RAW.length){showToast('⚠️ Upload data Excel terlebih dahulu');return;}const btn=document.getElementById('globalAiBtn');if(btn){btn.disabled=true;btn.textContent='⏳ Membuat analisis...';}Object.values(KPI_MAP_ODDP).forEach(generateODDPIndicator);if(btn){setTimeout(()=>{btn.disabled=false;btn.textContent='✨ Generate Analisis AI';},500);}if(show)showToast('✅ Analisis AI lokal ODDP selesai');}
function openAIKeyModal(){}function closeAIKeyModal(){}function startAIAnalysis(){}

/* ── LOGOUT ── */
function doLogout(){
  localStorage.removeItem('bersahaja_token');
  localStorage.removeItem('bersahaja_username');
  localStorage.removeItem('bersahaja_role');
  console.log('Logged out (redirect disabled for testing)');
}

/* ── PDF PROFESIONAL ── */
function downloadPDF(){
  if(!RAW.length){showToast('⚠️ Belum ada data');return;}
  generateAllODDPAnalysis(false);
  const w=window.open('','_blank');
  const data=getFiltered();
  const uniq=uniqNama(data);
  const latest=latestRows(data);
  const latestUniq=uniqNama(latest);
  const periods=getPeriods();
  const lastLabel=periods.length?getPL(periods[periods.length-1]):'Semua';
  const now=new Date().toLocaleString('id-ID',{day:'2-digit',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit'});
  const kpis=Object.values(KPI_MAP_ODDP);

  // ── Ringkasan KPI ──
  const kpiRows=kpis.map(k=>{
    const v=avgByUniq(uniq,k.field);
    const cat=catScore(v)||'–';
    const catColor=cat==='Sangat Baik'?'#F59E0B':cat==='Baik'?'#92610A':cat==='Cukup'?'#6B7280':'#dc2626';
    const bar=v!==null?`<div style="display:inline-block;width:${(v/3*80).toFixed(0)}px;height:6px;background:${catColor};border-radius:3px;vertical-align:middle;margin-right:6px"></div>`:'';
    return `<tr><td>${k.icon||'📊'} ${k.label||k.lbl||'–'}</td><td style="text-align:center;font-weight:700;font-size:13px">${v!==null?v.toFixed(2):'–'}</td><td>${bar}<span style="color:${catColor};font-weight:700;font-size:11px">${cat}</span></td></tr>`;
  }).join('');

  // ── Narasi AI per indikator ──
  let narasiSections='';
  kpis.forEach(k=>{
    const el=document.getElementById(k.domId);
    if(!el)return;
    const aiEl=el.querySelector('.ai-narasi');
    // Gunakan cleanText untuk ekstrak narasi bersih tanpa CSS variables
    const narasiTeks=aiEl?cleanText(aiEl.innerHTML):'Narasi belum digenerate. Tekan tombol Generate Analisis AI terlebih dahulu.';
    // Parse paragraf dari teks bersih
    const paraArr=narasiTeks.split(/(?:Gambaran Umum|Dinamika Tren|Faktor Lapangan|Contoh Kasus Positif|Contoh Caregiver Berprestasi|Kasus yang Memerlukan Perhatian|Caregiver yang Memerlukan Dukungan Tambahan|Rekomendasi Tindak Lanjut|Kondisi Saat Ini)/g).map(s=>s.trim()).filter(s=>s.length>10);
    const narasiHtml=paraArr.length>0
      ? paraArr.map(p=>`<p>${escapeHTML(p)}</p>`).join('')
      : `<p>${escapeHTML(narasiTeks.substring(0,600))}${narasiTeks.length>600?'…':''}</p>`;
    const icon=k.icon||'📊';
    const lbl=k.label||k.lbl||'Indikator';
    narasiSections+=`<div class="narasi-block"><div class="narasi-header">${icon} ${lbl}</div><div class="narasi-body">${narasiHtml}</div></div>`;
  });

  // ── Tabel wilayah per indikator ──
  let tabelWilayah='';
  kpis.forEach(k=>{
    let rows='';
    [['_desa','Desa'],['_kec','Kecamatan'],['_pk','Puskesmas']].forEach(([gf,gl])=>{
      avgByGroup(data,gf,k.field).forEach((x,i)=>{
        const cat=catScore(x.avg)||'–';
        const catColor=cat==='Sangat Baik'?'#F59E0B':cat==='Baik'?'#92610A':cat==='Cukup'?'#6B7280':'#dc2626';
        const bar=x.avg!==null?`<div style="display:inline-block;width:${(x.avg/3*60).toFixed(0)}px;height:5px;background:${catColor};border-radius:3px;vertical-align:middle;margin-right:4px"></div>`:'';
        rows+=`<tr class="${i%2===0?'':'alt'}"><td>${gl}</td><td style="font-weight:600">${escapeHTML(x.key)}</td><td style="text-align:center;font-weight:700">${x.avg!==null?x.avg.toFixed(2):'–'}</td><td>${bar}<span style="color:${catColor};font-weight:600;font-size:10px">${cat}</span></td><td style="text-align:center;color:#666">${x.n}</td></tr>`;
      });
    });
    tabelWilayah+=`<div class="section-break"><h3 class="section-title">${k.icon||'📊'} Sebaran ${k.label||k.lbl||'Indikator'} per Wilayah</h3>
      <table><thead><tr><th>Level</th><th>Nama Wilayah</th><th>Rata-rata Skor</th><th>Kategori</th><th>N Data</th></tr></thead>
      <tbody>${rows||'<tr><td colspan="5" style="text-align:center;color:#999">Belum ada data</td></tr>'}</tbody></table></div>`;
  });

  // ── Sebaran ODDP per wilayah ──
  let sebaranRows='';
  [['Kabupaten','_kab'],['Kecamatan','_kec'],['Puskesmas','_pk'],['Desa','_desa']].forEach(([lbl,field])=>{
    groupUniqueCount(data,field).forEach((x,i)=>{
      sebaranRows+=`<tr class="${i%2===0?'':'alt'}"><td>${lbl}</td><td style="font-weight:600">${escapeHTML(x.key)}</td><td style="text-align:center;font-weight:700">${x.n}</td></tr>`;
    });
  });

  // ── Overall score ──
  const overallVals=kpis.map(k=>avgByUniq(uniq,k.field)).filter(v=>v!==null);
  const overall=overallVals.length?overallVals.reduce((a,b)=>a+b,0)/overallVals.length:null;
  const overallCat=catScore(overall)||'–';
  const overallColor=overallCat==='Sangat Baik'?'#F59E0B':overallCat==='Baik'?'#92610A':overallCat==='Cukup'?'#6B7280':'#dc2626';

  const filterInfo=[
    SEL.kab.size?'Kab: '+[...SEL.kab].join(', '):'',
    SEL.kec.size?'Kec: '+[...SEL.kec].join(', '):'',
    SEL.pk.size?'PKM: '+[...SEL.pk].join(', '):'',
    SEL.desa.size?'Desa: '+[...SEL.desa].join(', '):'',
  ].filter(Boolean).join(' | ')||'Semua wilayah';

  const style=`
    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&display=swap');
    *{box-sizing:border-box;margin:0;padding:0}
    body{font-family:'Inter',Arial,sans-serif;color:#111827;background:#F4F5F7;font-size:12px;line-height:1.6}
    .page{max-width:900px;margin:0 auto;background:#fff;padding:0}
    /* COVER */
    .cover{background:linear-gradient(135deg,#111827 0%,#111827 50%,#111827 100%);color:#fff;padding:48px 40px 36px;position:relative;overflow:hidden}
    .cover::after{content:'';position:absolute;right:-60px;top:-60px;width:300px;height:300px;border-radius:50%;background:rgba(255,255,255,.05)}
    .cover-logo{margin-bottom:14px;line-height:0}
    .cover-brand{font-size:11px;letter-spacing:.2em;text-transform:uppercase;color:rgba(255,255,255,.6);margin-bottom:24px}
    .cover-title{font-size:28px;font-weight:700;margin-bottom:6px;line-height:1.2}
    .cover-sub{font-size:14px;color:rgba(255,255,255,.75);margin-bottom:32px}
    .cover-meta{display:flex;gap:32px;flex-wrap:wrap}
    .cover-meta-item{display:flex;flex-direction:column;gap:2px}
    .cover-meta-label{font-size:9px;letter-spacing:.12em;text-transform:uppercase;color:rgba(255,255,255,.5)}
    .cover-meta-val{font-size:13px;font-weight:600;color:#fff}
    /* OVERALL SCORE BOX */
    .score-box{background:linear-gradient(135deg,#FFFBEB,#FFFBEB);border:2px solid #F59E0B;border-radius:12px;padding:20px 28px;margin:24px 40px;display:flex;align-items:center;gap:28px}
    .score-num{font-size:48px;font-weight:700;color:${overallColor};line-height:1}
    .score-info h3{font-size:14px;font-weight:700;color:#111827;margin-bottom:4px}
    .score-info p{font-size:11px;color:#6B7280;line-height:1.6}
    .score-badge{display:inline-block;background:${overallColor};color:#fff;font-size:11px;font-weight:700;padding:3px 12px;border-radius:20px;margin-top:6px}
    /* KPI TABLE */
    .kpi-section{padding:0 40px 24px}
    .section-title{font-size:13px;font-weight:700;color:#111827;text-transform:uppercase;letter-spacing:.06em;margin:24px 0 10px;padding-bottom:6px;border-bottom:2px solid #E5E7EB;display:flex;align-items:center;gap:8px}
    .section-title::before{content:'';display:inline-block;width:4px;height:16px;background:#111827;border-radius:2px}
    table{width:100%;border-collapse:collapse;margin-bottom:16px;font-size:11.5px}
    th{background:#111827;color:#fff;padding:8px 10px;text-align:left;font-size:10px;letter-spacing:.06em;text-transform:uppercase;font-weight:600}
    td{padding:7px 10px;border-bottom:1px solid #E5E7EB;vertical-align:middle}
    tr.alt td{background:#F9FAFB}
    tr:hover td{background:#FFFBEB}
    /* NARASI */
    .narasi-block{margin:0 40px 20px;background:#F9FAFB;border:1px solid #E5E7EB;border-radius:10px;overflow:hidden}
    .narasi-header{background:#111827;color:#fff;padding:10px 16px;font-size:12px;font-weight:700;letter-spacing:.04em}
    .narasi-body{padding:14px 16px;font-size:11.5px;color:#374151;line-height:1.85}
    .narasi-body h4{font-size:11px;font-weight:700;color:#111827;margin:10px 0 4px;text-transform:uppercase;letter-spacing:.05em}
    .narasi-body p{margin-bottom:8px}
    .narasi-body strong{color:#111827}
    .narasi-body em{color:#6B7280;font-style:italic}
    /* SECTION BREAK */
    .section-break{padding:0 40px;margin-bottom:8px}
    /* FOOTER */
    .footer{background:#111827;color:rgba(255,255,255,.5);padding:16px 40px;font-size:10px;display:flex;justify-content:space-between;align-items:center;margin-top:32px}
    .footer strong{color:rgba(255,255,255,.8)}
    /* DIVIDER */
    .divider{height:1px;background:linear-gradient(90deg,#E5E7EB,#111827,#E5E7EB);margin:0 40px 20px}
    /* PRINT */
    @media print{
      @page{margin:10mm;size:A4}
      body{background:#fff}
      .page{max-width:100%}
      .cover{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .score-box{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      th{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .narasi-header{-webkit-print-color-adjust:exact;print-color-adjust:exact}
      .footer{-webkit-print-color-adjust:exact;print-color-adjust:exact}
    }
  `;

  const html=`<!DOCTYPE html><html lang="id"><head><meta charset="UTF-8">
  <title>Laporan Monitoring ODDP — BERSAHAJA</title>
  <style>${style}</style></head><body><div class="page">

  <div class="cover">
    <div class="cover-logo"><img src="data:image/png;base64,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" style="width:90px;height:90px;object-fit:contain;filter:drop-shadow(0 0 12px rgba(255,255,255,.4))" alt="BERSAHAJA Logo"></div>
    <div class="cover-brand">BERSAHAJA — Bersama Untuk Flores Yang Sehat Jiwa</div>
    <div class="cover-title">Laporan Monitoring ODDP</div>
    <div class="cover-sub">Sistem Informasi Manajemen Kesehatan Jiwa</div>
    <div class="cover-meta">
      <div class="cover-meta-item"><div class="cover-meta-label">Tanggal Cetak</div><div class="cover-meta-val">${now}</div></div>
      <div class="cover-meta-item"><div class="cover-meta-label">Periode</div><div class="cover-meta-val">${periods.map(getPL).join(', ')||'Semua'}</div></div>
      <div class="cover-meta-item"><div class="cover-meta-label">Filter Wilayah</div><div class="cover-meta-val">${filterInfo}</div></div>
      <div class="cover-meta-item"><div class="cover-meta-label">Total ODDP</div><div class="cover-meta-val">${uniq.length} orang</div></div>
    </div>
  </div>

  <div class="score-box">
    <div class="score-num">${(overall!==null&&overall!==undefined)?parseFloat(overall).toFixed(2):'–'}</div>
    <div class="score-info">
      <h3>Skor Keseluruhan ODDP</h3>
      <p>Rata-rata dari 5 indikator (ADL, Pengobatan, Sosial, Komunikasi, Produktif)<br>
      berdasarkan <strong>${uniq.length}</strong> ODDP unik pada periode dan filter aktif.</p>
      <span class="score-badge">${overallCat}</span>
    </div>
  </div>

  <div class="kpi-section">
    <div class="section-title">Ringkasan Indikator</div>
    <table><thead><tr><th>Indikator</th><th style="text-align:center">Skor</th><th>Status</th></tr></thead>
    <tbody>${kpiRows}</tbody></table>

    <div class="section-title">Sebaran ODDP per Wilayah</div>
    <table><thead><tr><th>Level</th><th>Wilayah</th><th style="text-align:center">Jumlah ODDP</th></tr></thead>
    <tbody>${sebaranRows}</tbody></table>
  </div>

  <div class="divider"></div>

  ${narasiSections?`<div style="padding:0 40px"><div class="section-title">Analisis Naratif per Indikator</div></div>${narasiSections}`:''}

  <div class="divider"></div>

  ${tabelWilayah}

  <div class="footer">
    <div><strong>BERSAHAJA</strong> — Sistem Monitoring ODDP &amp; Caregiver · Flores, NTT</div>
    <div>Skala skor: 0.0–0.9 Buruk · 1.0–1.9 Cukup · 2.0–2.5 Baik · 2.6–3.0 Sangat Baik</div>
  </div>

  </div>
  <script>window.onload=function(){window.print();}<\/script>
  </body></html>`;

  w.document.write(html);
  w.document.close();
  showToast('✅ Laporan profesional disiapkan!');
}

/* ── HEIGHTS ──
   Fondasi layout sekarang pakai CSS Grid native (lihat styles.css: body/.nav/.sidebar/.main)
   sehingga tidak perlu lagi JS untuk menghitung/menyuntik tinggi & posisi secara manual.
   Fungsi ini sengaja dikosongkan (bukan dihapus) agar semua pemanggilan lama di kode ini
   tetap aman tanpa efek samping. */
function updateHeights(){}
let _tt;
function showToast(msg){const t=document.getElementById('toast');t.textContent=msg;t.style.display='block';clearTimeout(_tt);_tt=setTimeout(()=>t.style.display='none',3500);}
function checkMobile(){const m=window.innerWidth<=900;const btn=document.getElementById('mobileFilterBtn');if(btn)btn.style.display=m?'inline-flex':'none';}
window.addEventListener('resize',checkMobile);

function initDashboard(){
  computeAll();
  ['kab','kec','pk','desa','nama'].forEach(dim=>SEL[dim]=new Set()); // kosong=semua
  tlMode='bulan'; // default: bulan agar label nama bulan tampil
  SEL.tl=new Set(ALL.bulan||[]);
  // Update active tab
  ['tabTahun','tabKuartal','tabBulan'].forEach(id=>{const el=document.getElementById(id);if(el)el.classList.remove('active');});
  const bTab=document.getElementById('tabBulan');if(bTab)bTab.classList.add('active');
  rebuildAllLists();
  // Sidebar: buka semua (mode extend)
  ['sbTL','sbKab','sbKec','sbPK','sbDesa','sbNama'].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    const chv=document.getElementById('chv-'+id);if(!chv)return;
    el.style.maxHeight='none'; el.style.overflow='';
    chv.classList.add('open');
  });
  // Semua section main → extend/buka
  ['secGender','secADL','secPeng','secSosial','secKom','secProd','secTable'].forEach(id=>{
    const el=document.getElementById(id);if(!el)return;
    const chv=document.getElementById('chv-'+id);if(!chv)return;
    el.style.maxHeight='none'; el.style.overflow='';
    chv.classList.add('open');
  });
  // badge disembunyikan
  checkMobile();
  requestAnimationFrame(()=>{render();});
}
checkMobile();

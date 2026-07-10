// admin.js — admin UI glue, reads/writes the same IndexedDB as script.js
import { } from ''; // placeholder for possible future modules (kept ES module for browser compatibility)

/* We reuse same DB name and wrapper logic as script.js for simplicity. Duplicate minimal DB helper */
const DB_NAME = 'vishnu-tools-db';
const DB_VERSION = 1;
const FILE_STORE = 'files';

class AdminDB {
  constructor(){ this.db = null; }
  async open(){
    if (this.db) return this.db;
    return new Promise((res, rej) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (e)=> { const db = e.target.result; if(!db.objectStoreNames.contains(FILE_STORE)) db.createObjectStore(FILE_STORE,{keyPath:'id',autoIncrement:true}); }
      req.onsuccess = ()=> { this.db = req.result; res(this.db); };
      req.onerror = ()=> rej(req.error);
    });
  }
  async getAllFiles(){
    await this.open();
    return new Promise((res, rej)=>{
      const s = this.db.transaction(FILE_STORE).objectStore(FILE_STORE);
      const r = s.getAll();
      r.onsuccess = ()=> res(r.result);
      r.onerror = ()=> rej(r.error);
    });
  }
  async exportAll(){
    const data = await this.getAllFiles();
    return JSON.stringify({ files:data, exportedAt:Date.now() });
  }
  async importJSON(json){
    const obj = JSON.parse(json);
    await this.open();
    const t = this.db.transaction(FILE_STORE,'readwrite');
    const s = t.objectStore(FILE_STORE);
    for (const f of obj.files || []) {
      // Remove id to let DB assign new id
      delete f.id;
      s.add(f);
    }
    return new Promise((res, rej) => { t.oncomplete = ()=> res(); t.onerror = ()=> rej(t.error); });
  }
}

const adminDB = new AdminDB();

/* UI helpers */
function $(s) { return document.querySelector(s); }
function $all(s){ return Array.from(document.querySelectorAll(s)); }
document.querySelectorAll('.sidebar button').forEach(b=>{
  b.addEventListener('click', ()=>{
    document.querySelectorAll('.sidebar button').forEach(x=>x.classList.remove('active'));
    b.classList.add('active');
    const panel = b.dataset.panel || b.getAttribute('data-panel');
    document.querySelectorAll('.panel').forEach(p=>p.classList.add('hidden'));
    if (panel) {
      document.getElementById(panel).classList.remove('hidden');
      document.getElementById('panelTitle').textContent = b.textContent.trim();
    } else {
      // fallback to overview
      document.getElementById('overview').classList.remove('hidden');
    }
  });
});

async function renderOverview(){
  const files = await adminDB.getAllFiles();
  $('#totalFiles').textContent = files.length;
  const size = files.reduce((s,f)=>s + (f.size||0),0);
  $('#totalSize').textContent = `${Math.round((size/1024)*10)/10} KB`;
  // simple monthly chart stub
  const ctx = document.getElementById('chartMonthly').getContext('2d');
  new Chart(ctx, {
    type:'line',
    data:{labels:['Jan','Feb','Mar','Apr','May','Jun'],datasets:[{label:'Uploads',data:[12,20,8,15,24,18],borderColor:'#60a5fa',backgroundColor:'rgba(96,165,250,0.12)'}]},
    options:{responsive:true,maintainAspectRatio:false}
  });
}

$('#exportBtn').addEventListener('click', async ()=>{
  const json = await adminDB.exportAll();
  const blob = new Blob([json], {type:'application/json'});
  saveAs(blob, `vishnu-tools-export-${Date.now()}.json`);
});

$('#importBtn').addEventListener('click', ()=> $('#importFile').click());
$('#importFile').addEventListener('change', async (ev)=>{
  const f = ev.target.files[0];
  if (!f) return;
  const txt = await f.text();
  await adminDB.importJSON(txt);
  alert('Imported');
  renderOverview();
});

/* Initialize */
async function initAdmin(){
  await adminDB.open();
  await renderOverview();
}
initAdmin();
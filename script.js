// script.js — Main front-end logic, IndexedDB, tools and PWA registration
// NOTE: uses pdf-lib (PDFLib) and pdf.js (pdfjsLib) from CDN loaded in index.html

const CONFIG = {
  DB_NAME: 'vishnu-tools-db',
  DB_VERSION: 1,
  FILE_STORE: 'files',
  META_STORE: 'meta'
};

/* Simple IndexedDB wrapper */
class DB {
  constructor(name, version) {
    this.name = name;
    this.version = version;
    this.db = null;
  }
  async open() {
    if (this.db) return this.db;
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.name, this.version);
      req.onupgradeneeded = (ev) => {
        const db = ev.target.result;
        if (!db.objectStoreNames.contains(CONFIG.FILE_STORE)) {
          db.createObjectStore(CONFIG.FILE_STORE, { keyPath: 'id', autoIncrement: true });
        }
        if (!db.objectStoreNames.contains(CONFIG.META_STORE)) {
          db.createObjectStore(CONFIG.META_STORE, { keyPath: 'key' });
        }
      };
      req.onsuccess = () => { this.db = req.result; resolve(this.db); };
      req.onerror = () => reject(req.error);
    });
  }
  tx(store, mode='readonly') {
    return this.db.transaction(store, mode).objectStore(store);
  }
  async addFile(entry) {
    await this.open();
    return new Promise((res, rej) => {
      const t = this.db.transaction(CONFIG.FILE_STORE, 'readwrite');
      const s = t.objectStore(CONFIG.FILE_STORE);
      s.add(entry).onsuccess = (e) => res(e.target.result);
      t.onerror = () => rej(t.error);
    });
  }
  async getAllFiles() {
    await this.open();
    return new Promise((res, rej) => {
      const s = this.db.transaction(CONFIG.FILE_STORE).objectStore(CONFIG.FILE_STORE);
      const req = s.getAll();
      req.onsuccess = () => res(req.result);
      req.onerror = () => rej(req.error);
    });
  }
  async updateFile(file) {
    await this.open();
    return new Promise((res, rej) => {
      const s = this.db.transaction(CONFIG.FILE_STORE, 'readwrite').objectStore(CONFIG.FILE_STORE);
      s.put(file).onsuccess = () => res(true);
      s.onerror = () => rej(s.error);
    });
  }
  async clear() {
    await this.open();
    return new Promise((res, rej) => {
      const s = this.db.transaction(CONFIG.FILE_STORE, 'readwrite').objectStore(CONFIG.FILE_STORE);
      s.clear().onsuccess = () => res();
      s.onerror = () => rej();
    });
  }
}

const db = new DB(CONFIG.DB_NAME, CONFIG.DB_VERSION);

/* Utility helpers */
const $ = (sel) => document.querySelector(sel);
const $$ = (sel) => Array.from(document.querySelectorAll(sel));
const bytesToKB = b => Math.round((b/1024)*10)/10;

/* Tools metadata (driven by admin but also default set here) */
const TOOLS = [
  { id: 'merge-pdf', title: 'Merge PDF', description: 'Combine multiple PDFs into one', enabled: true },
  { id: 'split-pdf', title: 'Split PDF', description: 'Split PDF into separate pages', enabled: true },
  { id: 'rotate-pdf', title: 'Rotate PDF', description: 'Rotate pages in a PDF', enabled: true },
  { id: 'preview-pdf', title: 'Preview PDF', description: 'Preview PDF in browser', enabled: true },
  { id: 'pdf-to-jpg', title: 'PDF → JPG', description: 'Export PDF pages as JPG images', enabled: true },
  { id: 'jpg-to-pdf', title: 'JPG → PDF', description: 'Combine JPG images into a PDF', enabled: true },
  { id: 'image-resize', title: 'Image Resize', description: 'Resize images client-side', enabled: true },
];

/* UI initialization */
function renderToolGrid() {
  const container = $('#toolGrid');
  container.innerHTML = '';
  TOOLS.filter(t => t.enabled).forEach(t => {
    const div = document.createElement('article');
    div.className = 'tool glass';
    div.innerHTML = `
      <h4>${t.title}</h4>
      <p>${t.description}</p>
      <div style="margin-top:auto;display:flex;gap:8px;justify-content:flex-end">
        <button data-tool="${t.id}" class="btn">Open</button>
      </div>
    `;
    container.appendChild(div);
  });
}
function bindToolButtons() {
  document.addEventListener('click', async (ev) => {
    const btn = ev.target.closest('button[data-tool]');
    if (!btn) return;
    const toolId = btn.dataset.tool;
    openTool(toolId);
  });
}

/* Workspace and specific tool UIs */
const workspace = $('#workspace');
const toolBody = $('#toolBody');
const toolTitle = $('#toolTitle');

function openTool(id) {
  toolTitle.textContent = TOOLS.find(t=>t.id===id)?.title ?? 'Tool';
  toolBody.innerHTML = '';
  workspace.classList.remove('hidden');
  if (id === 'merge-pdf') renderMergeTool();
  else if (id === 'split-pdf') renderSplitTool();
  else if (id === 'rotate-pdf') renderRotateTool();
  else if (id === 'preview-pdf') renderPreviewTool();
  else if (id === 'pdf-to-jpg') renderPdfToJpg();
  else if (id === 'jpg-to-pdf') renderJpgToPdf();
  else if (id === 'image-resize') renderImageResize();
}

$('#closeWorkspace').addEventListener('click', () => workspace.classList.add('hidden'));

/* Merge PDF tool */
function renderMergeTool(){
  toolBody.innerHTML = `
    <p>Select multiple PDF files to merge into a single PDF.</p>
    <input id="mergeFiles" type="file" accept="application/pdf" multiple />
    <div style="margin-top:12px;">
      <button id="mergeRun" class="btn primary">Merge & Download</button>
      <button id="saveMerge" class="btn">Save to Library</button>
    </div>
  `;
  $('#mergeRun').addEventListener('click', async ()=>{
    const input = $('#mergeFiles');
    if (!input.files.length) return alert('Select PDFs first');
    const merged = await mergePdfs(Array.from(input.files));
    const blob = await merged.saveAsBase64 ? merged : merged; // pdf-lib returns PDFDocument; we produce blob below
    const uint8 = await merged.save(); // returns Uint8Array
    const outBlob = new Blob([uint8], {type:'application/pdf'});
    saveAs(outBlob, `merged-${Date.now()}.pdf`);
  });
  $('#saveMerge').addEventListener('click', async ()=>{
    const input = $('#mergeFiles');
    if (!input.files.length) return alert('Select PDFs first');
    const merged = await mergePdfs(Array.from(input.files));
    const uint8 = await merged.save();
    const outBlob = new Blob([uint8], {type:'application/pdf'});
    const entry = { name:`merged-${Date.now()}.pdf`, type:'application/pdf', size:outBlob.size, created:Date.now(), blob: outBlob };
    await db.addFile(entry);
    alert('Saved to library');
    refreshRecent();
  });
}

async function mergePdfs(files){
  // Uses PDFLib (PDFLib.PDFDocument)
  const pdfDoc = await PDFLib.PDFDocument.create();
  for (const file of files){
    const arr = await file.arrayBuffer();
    const donor = await PDFLib.PDFDocument.load(arr);
    const copied = await pdfDoc.copyPages(donor, donor.getPageIndices());
    copied.forEach(p => pdfDoc.addPage(p));
  }
  return pdfDoc;
}

/* Split PDF tool */
function renderSplitTool(){
  toolBody.innerHTML = `
    <p>Select a PDF to split into separate pages (download as ZIP).</p>
    <input id="splitFile" type="file" accept="application/pdf" />
    <div style="margin-top:12px;">
      <button id="splitRun" class="btn primary">Split & Download ZIP</button>
      <button id="saveSplit" class="btn">Save all pages to Library</button>
    </div>
  `;
  $('#splitRun').addEventListener('click', async ()=>{
    const input = $('#splitFile');
    if (!input.files.length) return alert('Select a PDF');
    const file = input.files[0];
    const arr = await file.arrayBuffer();
    const donor = await PDFLib.PDFDocument.load(arr);
    const zip = new JSZip();
    for (let i=0;i<donor.getPageCount();i++){
      const newDoc = await PDFLib.PDFDocument.create();
      const [copied] = await newDoc.copyPages(donor, [i]);
      newDoc.addPage(copied);
      const bytes = await newDoc.save();
      zip.file(`page-${i+1}.pdf`, bytes);
    }
    const content = await zip.generateAsync({type:'blob'});
    saveAs(content, `split-${Date.now()}.zip`);
  });
  $('#saveSplit').addEventListener('click', async ()=>{
    const input = $('#splitFile'); if (!input.files.length) return alert('Select a PDF');
    const file = input.files[0];
    const arr = await file.arrayBuffer();
    const donor = await PDFLib.PDFDocument.load(arr);
    for (let i=0;i<donor.getPageCount();i++){
      const newDoc = await PDFLib.PDFDocument.create();
      const [copied] = await newDoc.copyPages(donor, [i]);
      newDoc.addPage(copied);
      const bytes = await newDoc.save();
      const blob = new Blob([bytes], {type:'application/pdf'});
      await db.addFile({ name:`${file.name}-page-${i+1}.pdf`, type:'application/pdf', size:blob.size, created:Date.now(), blob });
    }
    alert('Saved pages to library');
    refreshRecent();
  });
}

/* Rotate PDF tool */
function renderRotateTool(){
  toolBody.innerHTML = `
    <p>Rotate all pages or selected page angles and download.</p>
    <input id="rotateFile" type="file" accept="application/pdf" />
    <label>Rotate angle
      <select id="rotateAngle"><option value="90">90°</option><option value="180">180°</option><option value="270">270°</option></select>
    </label>
    <div style="margin-top:12px;">
      <button id="rotateRun" class="btn primary">Rotate & Download</button>
    </div>
  `;
  $('#rotateRun').addEventListener('click', async ()=>{
    const input = $('#rotateFile'); if (!input.files.length) return alert('Select a PDF');
    const file = input.files[0];
    const arr = await file.arrayBuffer();
    const pdf = await PDFLib.PDFDocument.load(arr);
    const angle = Number($('#rotateAngle').value);
    const radians = angle/90; // PDF-lib rotates by 90-degree multiples using rotation property
    for (let i=0;i<pdf.getPageCount();i++){
      const page = pdf.getPage(i);
      page.setRotation(page.getRotation().rotate(angle));
    }
    const bytes = await pdf.save();
    const out = new Blob([bytes], {type:'application/pdf'});
    saveAs(out, `${file.name.replace('.pdf','')}-rotated-${angle}.pdf`);
  });
}

/* Preview PDF tool */
function renderPreviewTool(){
  toolBody.innerHTML = `
    <p>Choose a PDF to preview inline.</p>
    <input id="previewFileInput" type="file" accept="application/pdf" />
    <div id="pdfPreviewWrap" style="margin-top:12px"></div>
  `;
  $('#previewFileInput').addEventListener('change', async (ev)=>{
    const f = ev.target.files[0]; if(!f) return;
    const url = URL.createObjectURL(f);
    // Use embed object for simplicity
    const wrap = $('#pdfPreviewWrap');
    wrap.innerHTML = `<object data="${url}" type="application/pdf" width="100%" height="600px">PDF preview not available. <a href="${url}" download>Download</a></object>`;
  });
}

/* PDF to JPG */
function renderPdfToJpg(){
  toolBody.innerHTML = `
    <p>Export PDF pages as JPG images.</p>
    <input id="pdfToJpgFile" type="file" accept="application/pdf" />
    <label>Quality <input id="jpgQuality" type="range" min="0.5" max="1" step="0.1" value="0.9" /></label>
    <div style="margin-top:12px;">
      <button id="exportJpgs" class="btn primary">Export JPGs ZIP</button>
    </div>
    <div id="pdfToJpgStatus"></div>
  `;
  $('#exportJpgs').addEventListener('click', async ()=>{
    const input = $('#pdfToJpgFile'); if(!input.files.length) return alert('Select PDF');
    const file = input.files[0]; const arr = await file.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({data:arr});
    const pdf = await loadingTask.promise;
    const zip = new JSZip();
    const quality = Number($('#jpgQuality').value);
    for (let i=1;i<=pdf.numPages;i++){
      const page = await pdf.getPage(i);
      const viewport = page.getViewport({scale:2});
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const ctx = canvas.getContext('2d');
      await page.render({canvasContext:ctx, viewport}).promise;
      const blob = await new Promise(res => canvas.toBlob(res, 'image/jpeg', quality));
      zip.file(`page-${i}.jpg`, blob);
      $('#pdfToJpgStatus').textContent = `Rendered ${i}/${pdf.numPages}`;
    }
    const out = await zip.generateAsync({type:'blob'});
    saveAs(out, `${file.name.replace('.pdf','')}-jpgs.zip`);
    $('#pdfToJpgStatus').textContent = 'Done';
  });
}

/* JPG to PDF */
function renderJpgToPdf(){
  toolBody.innerHTML = `
    <p>Convert one or many images to a single PDF.</p>
    <input id="jpgToPdfFiles" type="file" accept="image/*" multiple />
    <div style="margin-top:12px;">
      <button id="jpgToPdfRun" class="btn primary">Create PDF</button>
    </div>
  `;
  $('#jpgToPdfRun').addEventListener('click', async ()=>{
    const input = $('#jpgToPdfFiles'); if(!input.files.length) return alert('Select images');
    const files = Array.from(input.files);
    const pdfDoc = await PDFLib.PDFDocument.create();
    for (const f of files){
      const imgBytes = await f.arrayBuffer();
      let img;
      if (f.type === 'image/png') img = await pdfDoc.embedPng(imgBytes);
      else img = await pdfDoc.embedJpg(imgBytes);
      const page = pdfDoc.addPage([img.width, img.height]);
      page.drawImage(img,{x:0,y:0,width:img.width,height:img.height});
    }
    const bytes = await pdfDoc.save();
    const blob = new Blob([bytes], {type:'application/pdf'});
    saveAs(blob, `images-${Date.now()}.pdf`);
  });
}

/* Image resize */
function renderImageResize(){
  toolBody.innerHTML = `
    <p>Resize images (client-side) and download.</p>
    <input id="imgResizeFile" type="file" accept="image/*" />
    <div>
      <label>Width <input id="imgWidth" type="number" placeholder="px" /></label>
      <label>Height <input id="imgHeight" type="number" placeholder="px" /></label>
    </div>
    <div style="margin-top:12px;">
      <button id="imgResizeRun" class="btn primary">Resize & Download</button>
    </div>
  `;
  $('#imgResizeRun').addEventListener('click', async ()=>{
    const input = $('#imgResizeFile'); if(!input.files.length) return alert('Select an image');
    const f = input.files[0];
    const width = Number($('#imgWidth').value);
    const height = Number($('#imgHeight').value);
    const img = await createImageBitmap(f);
    const canvas = document.createElement('canvas');
    canvas.width = width || Math.round(img.width * ((height || img.height) / img.height));
    canvas.height = height || Math.round(img.height * (canvas.width / img.width));
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img,0,0,canvas.width,canvas.height);
    canvas.toBlob(blob => saveAs(blob, `${f.name.replace(/\.[^/.]+$/,"")}-resized.png`));
  });
}

/* Library & Recent files UI */
async function refreshRecent(){
  const files = await db.getAllFiles();
  const recent = files.sort((a,b)=>b.created - a.created).slice(0,6);
  const list = $('#recentList'); list.innerHTML = '';
  recent.forEach(f=>{
    const li = document.createElement('li');
    li.innerHTML = `<span>${f.name} <small style="color:var(--muted)">(${bytesToKB(f.size)} KB)</small></span><div><button class="btn small" data-id="${f.id}" data-action="download">Download</button></div>`;
    list.appendChild(li);
  });
  // bind download
  list.querySelectorAll('button[data-action="download"]').forEach(b=>{
    b.addEventListener('click', async (ev)=>{
      const id = Number(ev.target.dataset.id);
      const files = await db.getAllFiles();
      const entry = files.find(x=>x.id===id);
      if (!entry) return alert('File not found');
      saveAs(entry.blob, entry.name);
    });
  });
}

/* Refresh dashboard panels */
async function refreshDashboard(){
  const files = await db.getAllFiles();
  $('#totalFiles').textContent = files.length;
  const size = files.reduce((s,f)=>s + (f.size||0),0);
  $('#totalSize').textContent = `${bytesToKB(size)} KB`;
  const recentWrap = $('#recentUploads');
  recentWrap.innerHTML = files.slice(-6).reverse().map(f=>`<div>${f.name} <small>${bytesToKB(f.size)} KB</small></div>`).join('');
  const favWrap = $('#favorites');
  favWrap.innerHTML = (files.filter(f=>f.favorite)).map(f=>`<div>${f.name}</div>`).join('') || '<div>No favorites</div>';
}

/* Core init */
async function init(){
  renderToolGrid();
  bindToolButtons();
  refreshRecent();
  await db.open();
  await refreshDashboard();
  registerServiceWorker();
  bindThemeToggle();
  bindInstallPrompt();
  bindStartButton();
}
init();

/* Theme */
function bindThemeToggle(){
  const el = $('#themeToggle');
  el.addEventListener('click', ()=> {
    document.documentElement.classList.toggle('light');
  });
}

/* Start / scroll */
function bindStartButton(){
  $('#startBtn').addEventListener('click', ()=> location.href='#tools');
}

/* PWA service worker registration */
async function registerServiceWorker(){
  if ('serviceWorker' in navigator) {
    try {
      await navigator.serviceWorker.register('service-worker.js');
      console.log('SW registered');
    } catch(e){ console.warn('SW registration failed', e); }
  }
}

/* Install prompt */
let deferredPrompt;
function bindInstallPrompt(){
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    const btn = $('#installBtn');
    btn.classList.remove('hidden');
    btn.addEventListener('click', async () => {
      btn.classList.add('hidden');
      deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      console.log('Install result', outcome);
      deferredPrompt = null;
    });
  });
}

/* Helper: saveAs (FileSaver.js) is available */
window.saveAs = window.saveAs || (file => {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name || 'download';
  document.body.appendChild(a);
  a.click();
  a.remove();
});

/* Simple galaxy animation */
(function galaxy(){
  const canvas = document.getElementById('galaxy');
  const ctx = canvas.getContext('2d');
  let w,h,stars=[];
  function resize(){w=canvas.width=innerWidth; h=canvas.height=innerHeight;}
  window.addEventListener('resize', resize); resize();
  function initStars(){ stars=[]; for(let i=0;i<220;i++){ stars.push({x:Math.random()*w,y:Math.random()*h,r:Math.random()*1.4,s:Math.random()*0.5+0.1}) } }
  initStars();
  function frame(){
    ctx.clearRect(0,0,w,h);
    ctx.fillStyle='rgba(10,14,28,0.6)'; ctx.fillRect(0,0,w,h);
    for(const s of stars){
      s.x += (s.s*0.3);
      if (s.x > w) s.x = 0;
      ctx.beginPath(); ctx.fillStyle = `rgba(255,255,255,${s.s})`; ctx.arc(s.x,s.y,s.r,0,Math.PI*2); ctx.fill();
    }
    requestAnimationFrame(frame);
  }
  frame();
})();
// This module is requested only when the nationwide directory is opened.
export const base = new URL('../catalog/', import.meta.url);
export const format = n => n.toLocaleString('th-TH');
const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
};
let manifest;
export async function directory() {
  if (manifest) return manifest;
  const response = await fetch(new URL('index.json', base));
  if (!response.ok) throw Error('catalog index');
  manifest = await response.json();
  return manifest;
}

export async function readDistrict(url, [offset, size, count], signal) {
  const response = await fetch(url, {
    headers: { Range: 'bytes=' + offset + '-' + (offset + size - 1) },
    cache: 'no-store', signal
  });
  if (response.status !== 206 && response.status !== 200) throw Error('catalog download');
  const file = await response.blob();
  // Simple static servers may return the whole province instead of a byte range.
  const block = response.status === 200 ? file.slice(offset, offset + size) : file;
  if (block.size !== size) throw Error('catalog block');
  const data = await new Response(block.stream().pipeThrough(new DecompressionStream('gzip'))).json();
  if (!Array.isArray(data) || data.length !== count) throw Error('catalog count');
  return data;
}

export function areaFilters(root, index, change, initial = {}) {
  root.innerHTML = '<div class="cat-filters"><label>จังหวัด<select name="province"><option value="">ทุกจังหวัด</option></select></label><label>อำเภอ / เขต<select name="district"><option value="">ทุกอำเภอ / เขต</option></select></label></div>';
  const p = root.querySelector('[name=province]'), d = root.querySelector('[name=district]');
  for (const name of Object.keys(index.provinces).sort((a,b) => a.localeCompare(b,'th')))
    p.add(new Option(name, name));
  function districts() {
    d.length = 1;
    const region = index.provinces[p.value];
    d.disabled = !region;
    if (region) for (const [name, info] of Object.entries(region.districts).sort(([a],[b]) => a.localeCompare(b,'th')))
      d.add(new Option(name + ' · ' + format(info[2]) + ' ร้าน', name));
  }
  p.value = initial.province || '';
  districts();
  d.value = initial.district || '';
  p.onchange = () => { districts(); change(p.value, ''); };
  d.onchange = () => change(p.value, d.value);
}

const {types,profile,card} = CM.catalog;
const recent = new Map();
export function cafeCard(row, edit = false) {
  if (recent.size >= 120) recent.delete(recent.keys().next().value);
  recent.set(row[0],row);
  const template = document.createElement('template');
  template.innerHTML = card(profile(row),edit);
  return template.content.firstElementChild;
}

async function lookup(id) {
  if (recent.has(id)) return recent.get(id);
  const index = await directory();
  let offset = Number(id)-1;
  for (const p of Object.values(index.provinces)) {
    for (const info of Object.values(p.districts)) {
      if (offset < info[2]) {
        const row = (await readDistrict(new URL(p.file,base),info))[offset];
        if (row?.[0] === id) return row;
        throw Error('catalog id');
      }
      offset -= info[2];
    }
  }
}

export async function openProfile(root,id,edit) {
  const row = await lookup(id);
  if (!root.isConnected) return;
  if (!row) { root.textContent = 'ไม่พบร้านนี้'; return; }
  const cafe = profile(row);
  document.title = cafe.name + ' · Café Mood';
  if (edit) return CM.catalog.editor(cafe,root);
  CM.catalog.current = cafe;
  root.innerHTML = CM.catalog.detail(cafe);
}

const discoverArea = {};
const homeArea = {};
const adminArea = {};
class CafeDirectory extends HTMLElement {
  connectedCallback() {
    this.discover = this.hasAttribute('discover');
    this.innerHTML = '<div class="cat-area"></div><label class="cat-query">ค้นหาในอำเภอ<input type="search" disabled placeholder="ชื่อร้าน ตำบล หรือประเภท"></label><p role="status" class="muted small"></p><div class="cat-list"></div><button type="button" class="btn ghost" hidden></button>';
    this.q = this.querySelector('input');
    this.message = this.querySelector('[role=status]');
    this.list = this.querySelector('.cat-list');
    this.button = this.querySelector('button');
    this.edit = this.hasAttribute('edit') && CM.dev.isDev();
    this.area = this.edit ? adminArea : this.discover ? discoverArea : homeArea;
    this.q.oninput = () => { this.area.query = this.q.value; this.filter(); };
    this.list.onclick = e => {
      const a = e.target.closest('a');
      if (a) this.area.selected = a.hash.split('-').pop();
    };
    this.start();
  }
  disconnectedCallback() { this.request?.abort(); }
  retry(message, action) {
    this.message.textContent = message;
    this.button.hidden = false;
    this.button.textContent = 'ลองอีกครั้ง';
    this.button.onclick = action;
  }
  async start() {
    this.button.hidden = true;
    if (typeof DecompressionStream === 'undefined') {
      this.message.textContent = 'กรุณาอัปเดตเบราว์เซอร์เพื่อเปิดข้อมูลคาเฟ่แบบบีบอัด';
      return;
    }
    this.message.textContent = 'กำลังโหลดรายชื่อพื้นที่…';
    try {
      this.index = await directory();
      if (!this.isConnected) return;
      const area = this.area;
      const select = (province, district) => {
        Object.assign(area, {province, district, query:'', samples:null, rows:null, selected:null});
        this.selectDistrict(province, district);
      };
      areaFilters(this.querySelector('.cat-area'), this.index, select, area);
      this.selectDistrict(area.province || '', area.district || '');
    } catch { this.retry('โหลดรายชื่อพื้นที่ไม่สำเร็จ', () => this.start()); }
  }
  async selectDistrict(province, district) {
    this.q.parentElement.hidden = this.discover && !district;
    this.request?.abort();
    this.rows = this.matches = [];
    this.list.replaceChildren();
    this.button.hidden = true;
    this.q.disabled = true;
    this.q.value = this.area.query || '';
    const region = this.index.provinces[province];
    if (!district && !this.discover) {
      this.message.textContent = province ? 'เลือกอำเภอหรือเขตเพื่อดูร้าน' : format(this.index.total) + ' ร้าน · เลือกจังหวัดเพื่อเริ่มค้นหา';
      return;
    }
    const request = this.request = new AbortController();
    const read = (p, info) => readDistrict(new URL(p.file,base), info, request.signal);
    this.message.textContent = 'กำลังโหลดร้านใน' + (district || province || 'ประเทศไทย') + '…';
    try {
      if (!district) {
        // Sample just three district blocks instead of downloading whole provinces.
        const areas = (region ? [region] : Object.values(this.index.provinces))
          .flatMap(p => Object.values(p.districts).map(info => [p, info]));
        const total = areas.reduce((n, [,info]) => n + info[2], 0);
        const pick = list => list.splice(Math.floor(Math.random() * list.length), 1)[0];
        const samples = this.area.samples || await Promise.all(Array.from({length:Math.min(3, areas.length)}, async () => {
          const rows = await read(...pick(areas));
          const picks = [];
          while (rows.length && picks.length < 2) {
            const row = pick(rows);
            if (!CM.catalog.closed(profile(row).r)) picks.push(row);
          }
          return picks;
        }));
        if (request.signal.aborted) return;
        this.area.samples = samples;
        for (const row of samples.flat()) if (!CM.catalog.closed(profile(row).r)) this.list.append(cafeCard(row));
        this.message.textContent = 'สุ่มจาก ' + format(total) + ' ร้าน · เลือกอำเภอเพื่อค้นหา';
        this.button.textContent = 'สุ่มร้านใหม่';
        this.button.hidden = false;
        this.button.onclick = () => { this.area.samples = null; this.selectDistrict(province, ''); };
        return;
      }
      const rows = this.area.rows || await read(region, region.districts[district]);
      if (request.signal.aborted) return;
      this.area.rows = this.rows = rows;
      this.search = rows.map(row => {
        const {r} = profile(row);
        return [r[2],r[5],r[6],r[9],types[r[9]]].join('\n').toLocaleLowerCase();
      });
      this.q.disabled = false;
      this.filter();
    } catch {
      if (!request.signal.aborted) this.retry('โหลดรายชื่อร้านไม่สำเร็จ', () => this.selectDistrict(province, district));
    }
  }
  filter() {
    const q = this.q.value.trim().toLocaleLowerCase();
    this.matches = this.rows.filter((row,i) => !q || this.search[i].includes(q));
    this.shown = 0;
    this.list.replaceChildren();
    this.more();
    if (this.area.selected) {
      const id = this.area.selected;
      this.area.selected = null;
      const i = this.matches.findIndex(r => r[0] === id);
      if (i >= 0) {
        while (this.shown <= i) this.more();
        this.list.children[i].scrollIntoView({block:'center'});
      }
    }
  }
  more() {
    for (const r of this.matches.slice(this.shown, this.shown + 30)) {
      this.list.append(cafeCard(r,this.edit));
      this.shown++;
    }
    this.message.textContent = this.matches.length ? 'แสดง ' + format(this.shown) + ' จาก ' + format(this.matches.length) + ' ร้าน' : 'ไม่พบร้านที่ตรงกับคำค้นในอำเภอนี้';
    this.button.hidden = this.shown >= this.matches.length;
    this.button.textContent = 'ดูอีก ' + Math.min(30,this.matches.length-this.shown) + ' ร้าน';
    this.button.onclick = () => this.more();
  }
}
customElements.define('cafe-directory', CafeDirectory);

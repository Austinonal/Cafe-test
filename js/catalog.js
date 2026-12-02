// This module is requested only when the nationwide directory is opened.
const base = new URL('../catalog/', import.meta.url);
const format = n => n.toLocaleString('th-TH');
const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  return node;
};
let manifest;
async function directory() {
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

function link(value, label) {
  try {
    const url = new URL(value);
    if (!['https:', 'http:'].includes(url.protocol)) return el('span', value);
    const a = el('a', label || url.hostname);
    a.href = url.href;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  } catch { return el('span', value); }
}

class CafeDirectory extends HTMLElement {
  connectedCallback() {
    this.innerHTML = '<div class="cat-filters"><label>จังหวัด<select name="province"><option value="">เลือกจังหวัด</option></select></label><label>อำเภอ / เขต<select name="district" disabled><option value="">เลือกอำเภอ / เขต</option></select></label></div><label class="cat-query">ค้นหาในอำเภอ<input type="search" disabled placeholder="ชื่อร้าน ตำบล หรือประเภท"></label><p role="status" class="muted small"></p><div class="cat-list"></div><button type="button" class="btn ghost" hidden></button>';
    this.p = this.querySelector('[name=province]');
    this.d = this.querySelector('[name=district]');
    this.q = this.querySelector('input');
    this.message = this.querySelector('[role=status]');
    this.list = this.querySelector('.cat-list');
    this.button = this.querySelector('button');
    this.p.onchange = () => this.selectProvince();
    this.d.onchange = () => this.selectDistrict();
    this.q.oninput = () => this.filter();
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
      for (const p of Object.keys(this.index.provinces).sort((a,b) => a.localeCompare(b,'th')))
        this.p.add(new Option(p,p));
      this.selectProvince();
    } catch { this.retry('โหลดรายชื่อพื้นที่ไม่สำเร็จ', () => this.start()); }
  }
  selectProvince() {
    this.d.length = 1;
    const region = this.index.provinces[this.p.value];
    this.d.disabled = !region;
    if (region) for (const [d, info] of Object.entries(region.districts).sort(([a],[b]) => a.localeCompare(b,'th')))
      this.d.add(new Option(d + ' · ' + format(info[2]) + ' ร้าน', d));
    this.selectDistrict();
  }
  async selectDistrict() {
    this.request?.abort();
    this.rows = this.matches = [];
    this.list.replaceChildren();
    this.button.hidden = true;
    this.q.disabled = true;
    this.q.value = '';
    if (!this.d.value) {
      this.message.textContent = this.p.value ? 'เลือกอำเภอหรือเขตเพื่อดูร้าน' : format(this.index.total) + ' ร้าน · เลือกจังหวัดเพื่อเริ่มค้นหา';
      return;
    }
    const region = this.index.provinces[this.p.value];
    const request = this.request = new AbortController();
    this.message.textContent = 'กำลังโหลดร้านใน' + this.d.value + '…';
    try {
      const rows = await readDistrict(new URL(region.file, base), region.districts[this.d.value], request.signal);
      if (request.signal.aborted) return;
      this.rows = rows;
      this.q.disabled = false;
      this.filter();
    } catch {
      if (!request.signal.aborted) this.retry('โหลดรายชื่อร้านไม่สำเร็จ', () => this.selectDistrict());
    }
  }
  filter() {
    const q = this.q.value.trim().toLocaleLowerCase();
    this.matches = this.rows.filter(r => !q || [2,5,6,9].some(i => r[i]?.toLocaleLowerCase().includes(q)));
    this.shown = 0;
    this.list.replaceChildren();
    this.more();
  }
  more() {
    for (const r of this.matches.slice(this.shown, this.shown + 30)) {
      const card = el('details'), summary = el('summary');
      const types = {coffee_shop:'ร้านกาแฟ',cafe:'คาเฟ่',bubble_tea_shop:'ร้านชาไข่มุก',coffee_roastery:'โรงคั่วกาแฟ'};
      summary.append(el('strong',r[2]),el('small',[r[5],types[r[9]] || r[9],r[34]].filter(Boolean).join(' · ')));
      card.append(summary);
      card.addEventListener('toggle', () => {
        if (!card.open || card.querySelector('dl')) return;
        const dl = el('dl');
        for (const [i,v] of Object.entries(r)) {
          if (+i < 5) continue;
          dl.append(el('dt',this.index.fields[i]));
          const dd = el('dd');
          if (/^https?:\/\//i.test(v)) {
            for (const u of v.split(' | ')) dd.append(link(u,+i===19?'เปิดแผนที่':null),' ');
          } else dd.textContent = v;
          dl.append(dd);
        }
        card.append(dl);
      });
      this.list.append(card);
      this.shown++;
    }
    this.message.textContent = this.matches.length ? 'แสดง ' + format(this.shown) + ' จาก ' + format(this.matches.length) + ' ร้าน' : 'ไม่พบร้านที่ตรงกับคำค้นในอำเภอนี้';
    this.button.hidden = this.shown >= this.matches.length;
    this.button.textContent = 'ดูอีก ' + Math.min(30,this.matches.length-this.shown) + ' ร้าน';
    this.button.onclick = () => this.more();
  }
}
customElements.define('cafe-directory', CafeDirectory);

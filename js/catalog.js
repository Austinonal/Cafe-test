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

const types = {coffee_shop:'ร้านกาแฟ',cafe:'คาเฟ่',bubble_tea_shop:'ร้านชาไข่มุก',coffee_roastery:'โรงคั่วกาแฟ',restaurant:'ร้านอาหาร',bakery:'เบเกอรี',coffee:'ร้านกาแฟ'};
const covers = [
  ['nature','#1F3B2D','#6F9A72'], ['coffee','#6B362B','#DC9556'],
  ['bright','#B4561F','#F0B66B'], ['urban','#26323D','#8FA3B3'],
  ['creative','#532952','#C95F83'], ['cozy','#6B4A2E','#C8A27A'],
  ['social','#2C6A76','#8BC9BB'], ['dark','#2A1240','#926DB5']
];

export function cafeCard(r, onMap = false) {
  const card = el('details'), summary = el('summary');
  const thumb = el('span'), body = el('span');
  const [motif, ...palette] = covers[+r[0] % covers.length];
  const iced = r[9] === 'bubble_tea_shop' || +r[0] % 3 === 0;
  thumb.className = 'thumb';
  thumb.innerHTML = CM.art.coverArt({palette, attr:{[motif]:1}}) +
    CM.art.drinkArt({temp:iced ? 'iced' : 'hot', colors:iced ? ['#F7D299','#8F4933'] : ['#B77643','#44251C']});
  body.className = 'rc-body';
  body.append(el('strong',r[2]), el('small',[r[5],r[4],r[3]].filter(Boolean).join(' · ')),
    el('small',[types[r[9]] || r[9],r[34]].filter(Boolean).join(' · ')));
  summary.append(thumb,body);
  card.append(summary);
  card.addEventListener('toggle', () => {
    if (!card.open || card.querySelector('dl')) return;
    const actions = el('div');
    actions.className = 'cat-actions';
    if (!onMap && r[7] && r[8]) {
      const pin = el('a','ดูบน Map');
      pin.className = 'btn primary sm';
      pin.href = '#/map/' + r[0];
      actions.append(pin);
    }
    if (r[19]) {
      const maps = link(r[19],'Google Maps');
      maps.className = 'btn ghost sm';
      actions.append(maps);
    }
    const details = el('dl'), source = el('dl');
    for (const [i,v] of Object.entries(r)) {
      if (+i < 6 || +i === 9 || +i === 19) continue;
      const dl = (+i >= 32 && +i !== 34 && +i !== 35) || +i === 7 || +i === 8 ? source : details;
      dl.append(el('dt',manifest.fields[i]));
      const dd = el('dd');
      if (/^https?:\/\//i.test(v)) {
        for (const u of v.split(' | ')) dd.append(link(u),' ');
      } else dd.textContent = v;
      dl.append(dd);
    }
    const more = el('details');
    more.className = 'cat-source';
    more.append(el('summary',r[7] ? 'พิกัดและแหล่งข้อมูล' : 'แหล่งข้อมูล'),source);
    card.append(actions,details,more);
  });
  return card;
}

const discoverArea = {};
const homeArea = {};
class CafeDirectory extends HTMLElement {
  connectedCallback() {
    this.discover = this.hasAttribute('discover');
    this.innerHTML = '<div class="cat-area"></div><label class="cat-query">ค้นหาในอำเภอ<input type="search" disabled placeholder="ชื่อร้าน ตำบล หรือประเภท"></label><p role="status" class="muted small"></p><div class="cat-list"></div><button type="button" class="btn ghost" hidden></button>';
    this.q = this.querySelector('input');
    this.message = this.querySelector('[role=status]');
    this.list = this.querySelector('.cat-list');
    this.button = this.querySelector('button');
    this.area = this.discover ? discoverArea : homeArea;
    this.q.oninput = () => { this.area.query = this.q.value; this.filter(); };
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
        Object.assign(area, {province, district, query:''});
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
        const samples = await Promise.all(Array.from({length:Math.min(3, areas.length)}, async () => {
          const rows = await read(...pick(areas));
          return [pick(rows), pick(rows)].filter(Boolean);
        }));
        if (request.signal.aborted) return;
        for (const row of samples.flat()) this.list.append(cafeCard(row));
        this.message.textContent = 'สุ่มจาก ' + format(total) + ' ร้าน · เลือกอำเภอเพื่อค้นหา';
        this.button.textContent = 'สุ่มร้านใหม่';
        this.button.hidden = false;
        this.button.onclick = () => this.selectDistrict(province, '');
        return;
      }
      const rows = await read(region, region.districts[district]);
      if (request.signal.aborted) return;
      this.rows = rows;
      this.q.disabled = false;
      this.filter();
    } catch {
      if (!request.signal.aborted) this.retry('โหลดรายชื่อร้านไม่สำเร็จ', () => this.selectDistrict(province, district));
    }
  }
  filter() {
    const q = this.q.value.trim().toLocaleLowerCase();
    this.matches = this.rows.filter(r => !q || [r[2],r[5],r[6],r[9],types[r[9]]].some(v => v?.toLocaleLowerCase().includes(q)));
    this.shown = 0;
    this.list.replaceChildren();
    this.more();
  }
  more() {
    for (const r of this.matches.slice(this.shown, this.shown + 30)) {
      this.list.append(cafeCard(r));
      this.shown++;
    }
    this.message.textContent = this.matches.length ? 'แสดง ' + format(this.shown) + ' จาก ' + format(this.matches.length) + ' ร้าน' : 'ไม่พบร้านที่ตรงกับคำค้นในอำเภอนี้';
    this.button.hidden = this.shown >= this.matches.length;
    this.button.textContent = 'ดูอีก ' + Math.min(30,this.matches.length-this.shown) + ' ร้าน';
    this.button.onclick = () => this.more();
  }
}
customElements.define('cafe-directory', CafeDirectory);

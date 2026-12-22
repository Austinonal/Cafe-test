import {base, format, directory, areaFilters, readDistrict, cafeCard} from './catalog.js';

export async function mount(map, target) {
  const area = document.getElementById('catalogArea');
  const count = document.getElementById('mapCount');
  const cards = document.getElementById('mapCard');
  const [index, response] = await Promise.all([directory(), fetch(new URL('points.bin', base))]);
  if (!response.ok) throw Error('catalog points');
  const points = new Int32Array(await response.arrayBuffer());
  if (points.length !== index.total * 2) throw Error('catalog point count');
  if (!area.isConnected) return;

  // Offsets in the packed coordinate array follow the manifest's district order.
  const districts = [];
  let start = 0;
  for (const [province, p] of Object.entries(index.provinces)) {
    for (const [district, info] of Object.entries(p.districts)) {
      districts.push({province, district, file:p.file, info, start, end:start + info[2]});
      start += info[2];
    }
  }
  const lat = i => points[2*i] / 1e6;
  const lon = i => points[2*i+1] / 1e6;
  const markers = L.layerGroup().addTo(map);
  let first, end, mapped, request;
  map.on('unload', () => request?.abort());

  async function show(ids) {
    request?.abort();
    const controller = request = new AbortController();
    cards.textContent = 'กำลังโหลดข้อมูลร้าน…';
    try {
      const blocks = new Map();
      const rows = await Promise.all(ids.map(async i => {
        const d = districts.find(d => i < d.end);
        if (!blocks.has(d)) blocks.set(d, readDistrict(new URL(d.file,base), d.info, controller.signal));
        return (await blocks.get(d))[i - d.start];
      }));
      if (controller.signal.aborted || !cards.isConnected) return;
      const items = rows.map(row => cafeCard(row));
      cards.replaceChildren(...items);
      cards.onclick = e => {
        if (!e.target.closest('.cat-row')) return;
        const [province,district] = Array.from(area.querySelectorAll('select'), s => s.value);
        history.replaceState({catalogMap:{province,district,center:map.getCenter(),zoom:map.getZoom(),ids}}, '');
      };
      items[0].scrollIntoView({block:'center'});
    } catch {
      if (controller.signal.aborted) return;
      const retry = document.createElement('button');
      retry.className = 'btn ghost';
      retry.textContent = 'โหลดข้อมูลร้านไม่สำเร็จ · ลองอีกครั้ง';
      retry.onclick = () => show(ids);
      cards.replaceChildren(retry);
    }
  }

  function draw() {
    markers.clearLayers();
    const b = map.getBounds(), size = map.getSize();
    const west = b.getWest(), east = b.getEast(), north = b.getNorth(), south = b.getSouth();
    const cols = size.x / (east - west) / 80, rows = size.y / (north - south) / 80;
    const cells = new Map();
    let visible = 0;
    for (let i = first; i < end; i++) {
      const y = lat(i), x = lon(i);
      if (!y || y > north || y < south || x < west || x > east) continue;
      visible++;
      const key = Math.floor((north-y)*rows) * (Math.floor(size.x/80)+1) + Math.floor((x-west)*cols);
      if (!cells.has(key)) cells.set(key, {x:0, y:0, ids:[]});
      const cell = cells.get(key);
      cell.ids.push(i);
      cell.x += x;
      cell.y += y;
    }
    // Adjacent cells can have their cafés right on the shared edge.
    const groups = [];
    for (const {x,y,ids} of cells.values()) {
      const center = [y/ids.length, x/ids.length];
      const pixel = map.latLngToContainerPoint(center);
      const near = groups.find(g => g.pixel.distanceTo(pixel) < 52);
      if (near) for (const i of ids) near.ids.push(i);
      else groups.push({center,pixel,ids});
    }
    for (const {center,ids} of groups) {
      const n = ids.length;
      const zoom = n > 1 && map.getZoom() < 17;
      const title = (zoom ? 'ซูมดู ' : 'ดูข้อมูล ') + format(n) + ' ร้าน';
      const icon = L.divIcon({className:'cat-marker', iconSize:[44,44],
        html:n === 1 ? CM.icon('cup',22) : n >= 10000 ? Math.floor(n/1000) + 'k' : format(n)});
      L.marker(center, {icon, title, alt:title}).addTo(markers).on('click', () => {
        if (zoom) map.setView(center, Math.min(17, map.getZoom()+2));
        else show(ids);
      });
    }
    count.textContent = 'แสดง ' + format(visible) + ' จาก ' + format(mapped) + ' ร้านที่มีพิกัด · แตะหมุดเพื่อดูร้าน';
  }

  function select(province, district) {
    request?.abort();
    cards.replaceChildren();
    const chosen = districts.filter(d => (!province || d.province === province) && (!district || d.district === district));
    first = chosen[0].start;
    end = chosen[chosen.length-1].end;
    mapped = 0;
    const bounds = L.latLngBounds();
    for (let i = first; i < end; i++) {
      if (!lat(i)) continue;
      mapped++;
      if (province) bounds.extend([lat(i),lon(i)]);
    }
    if (bounds.isValid()) {
      map.off('moveend', draw);
      map.fitBounds(bounds, {padding:[30,30], maxZoom:16, animate:false});
      map.on('moveend', draw);
    }
    draw();
  }

  cards.classList.add('cat-list');
  const previous = history.state?.catalogMap;
  areaFilters(area, index, select, previous);
  if (previous) {
    select(previous.province,previous.district);
    map.setView(previous.center,previous.zoom,{animate:false});
    map.on('moveend', draw);
    draw();
    return show(previous.ids);
  }
  const i = Number(target)-1;
  const focus = Number.isInteger(i) && i >= 0 && i < index.total && lat(i);
  if (focus) map.setView([lat(i),lon(i)], 17, {animate:false});
  select('', '');
  map.on('moveend', draw);
  if (focus) show([i]);
}

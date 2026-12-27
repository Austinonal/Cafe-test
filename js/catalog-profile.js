/* Nationwide profiles stay separate from the full Mood/Studio model. */
(function () {
  const D = CM.data, S = CM.store, I = CM.icon;
  const missing = 'ยังไม่พบ';
  const types = {coffee_shop:'ร้านกาแฟ',cafe:'คาเฟ่',bubble_tea_shop:'ร้านชาไข่มุก',coffee_roastery:'โรงคั่วกาแฟ',restaurant:'ร้านอาหาร',bakery:'เบเกอรี',coffee:'ร้านกาแฟ'};
  const covers = [
    ['nature','#1F3B2D','#6F9A72'], ['coffee','#6B362B','#DC9556'],
    ['bright','#B4561F','#F0B66B'], ['urban','#26323D','#8FA3B3'],
    ['creative','#532952','#C95F83'], ['cozy','#6B4A2E','#C8A27A'],
    ['social','#2C6A76','#8BC9BB'], ['dark','#2A1240','#926DB5']
  ];
  const dna = ['nature','photo','coffee','quiet','work','cozy'];
  const facilities = {25:'Wi-Fi',26:'ปลั๊กไฟ',27:'นั่งทำงาน',28:'ที่จอดรถยนต์',moto:'ที่จอดมอเตอร์ไซค์',29:'Pet friendly',30:'พื้นที่นั่ง',air:'แอร์ / เครื่องฟอกอากาศ',access:'ทางลาด / ห้องน้ำเข้าถึงได้'};
  const fields = {
    'ข้อมูลหน้าร้าน': {6:'ที่อยู่',9:'ประเภท',10:'ประเภทกาแฟ',11:'ราคาต่อคน',13:'เวลาเปิด–ปิด',14:'วันหยุด',34:'สถานะ',35:'หลักฐานสถานะ',20:'จำนวนรีวิว Wongnai',21:'คะแนน Wongnai (0–5)',repeat:'ลูกค้ากลับมาซ้ำ (%)'},
    'บรรยากาศและเมนู': {22:'จุดเด่น',23:'บรรยากาศ',24:'เหมาะกับใคร',12:'เมนู (แยกด้วยเครื่องหมายจุลภาค)',pick:'เมนูแนะนำครั้งแรก',owner:'เมนูแนะนำโดยเจ้าของ',31:'วิวและสถานที่พิเศษ',spot:'มุมถ่ายรูป',time:'เวลาถ่ายรูป',tip:'เคล็ดลับถ่ายรูป',secret:'ความลับของร้าน'},
    'การเดินทางและช่วงเวลา': {travel:'การเดินทาง',busy:'ช่วงที่คนไปบ่อย',live:'ข้อมูลจากร้าน',quest:'กิจกรรมของร้าน',stamp:'บัตรสะสมแต้ม'},
    'Café DNA · 0–10': Object.fromEntries(D.DIMS.map(k => [k,D.DIM_TH[k]])),
    'Facilities': facilities,
    'ติดต่อและแหล่งข้อมูล': {15:'Facebook',16:'Instagram',17:'TikTok',18:'เว็บไซต์',source:'ลิงก์อ้างอิงเพิ่มเติม'}
  };
  const brands = [
    [/^starbucks\b|^สตาร์บัคส์/i,'Caffè Latte','https://www.starbucks.com/menu/product/407/hot'],
    [/^hop\s*chafe\b|^ฮ็อป\s*ชาเฟ่/i,'ชานมไข่มุก','https://hopchafe.co.th/'],
    [/^caf[eé]['’]?\s*amazon|^คาเฟ่\s*อเมซอน/i, 'อเมซอน, แบล็คคอฟฟี่, ลาเต้อเมซอน','https://www.cafe-amazon.com/products'],
    [/^punthai\s*coffee|^กาแฟพันธุ์ไทย/i, 'อเมริกาโน, ลาเต้, เอสเพรสโซ','https://www.punthaicoffee.com/product/เมนูกาแฟ'],
    [/^inthanin\s*coffee|^อินทนิล\s*คอฟฟี่/i, 'เอสเพรสโซ่, อเมริกาโน่, โกโก้','https://www.inthanincoffee.com/th'],
    [/^chatramue|^ชาตรามือ/i, 'ชาไทย, ชาเขียวนม, ชาดำเย็น','https://www.cha-thai.com/menu']
  ];
  function research(r) {
    const name = r[2].trim();
    if (r[4] === 'แม่ริม' && /^Akha Ama Living Factory/i.test(name))
      return {22:'โรงคั่วกาแฟท่ามกลางต้นไม้ในแม่ริม',23:'โถงเพดานสูง รับแสงธรรมชาติ',12:'พิกโคโลลาเต้, แฟลตไวต์, ชาดอกกาแฟ',spot:'ชั้นสอง มองลงมาเห็นโรงคั่ว',source:'https://thaitripmap.com/en/p/akha-ama-living-factory/'};
    if (r[4] === 'หาดใหญ่' && /^point coffee space$/i.test(name))
      return {12:'จอห์นนี่เอสแปสโซ่, ดริปเย็น, คาราเมลลาเต้',spot:'สวนหลังร้าน',air:'มีแอร์ตามรีวิว',28:'ริมถนนหน้าร้านตามรีวิว',source:'https://www.wongnai.com/restaurants/732679NX-point-coffee-space'};
    if (r[3] === 'กรุงเทพมหานคร' && (name === 'Factory Coffee - BKK พญาไท' || (name === 'Factory Coffee' && r[6] === '49 Phaya Thai Rd')))
      return {12:'Mrs. Cold + Ice, Phayathai',22:'กาแฟนมเย็นซิกเนเจอร์ Mrs. Cold',source:'https://www.wongnai.com/restaurants/149430aq-factory-coffee-bangkok/menu/items/80848'};
    if (r[4] === 'เมืองแพร่' && /^lusky coffee$/i.test(name))
      return {25:'ฟรี',source:'https://www.wongnai.com/restaurants/3335602SZ-lusky-coffee-ลูสกี้'};
    const brand = brands.find(([pattern]) => pattern.test(name));
    return brand && !r[12] ? {brand:brand[1],menuUrl:brand[2]} : {};
  }

  function profile(row, local = S.get().dev.catalog) {
    const id = 'th-' + row[0];
    const key = row[40] || JSON.stringify([row[2],row[3],row[4],row[7],row[8],row[33]]);
    const r = {...research(row), ...row, ...CM.content.catalog?.[key], ...local?.[key]};
    if (r[30]) r[30] = r[30].replace(/(indoor|outdoor)_seating=(yes|no|only)/g, (_,zone,v) =>
      (v === 'no' ? 'ไม่มี' : v === 'only' ? 'เฉพาะ' : 'มี') + (zone === 'indoor' ? 'ที่นั่งในร้าน' : 'ที่นั่งกลางแจ้ง'));
    const [motif,...palette] = covers[+row[0] % covers.length];
    const drinks = (r[12] || r.brand || '').split(/[,，\n]/).map(name => ({name:name.trim()})).filter(d => d.name);
    const area = [r[5],r[4],r[3]].filter(Boolean).join(' · ');
    return {id, key, name:r[2], area, palette, attr:{[motif]:1}, drinks, r, row};
  }
  const closed = r => /ปิดกิจการ|ปิดถาวร/.test(r[34]);
  // Only count evidence before a negation in the same phrase.
  const positive = (text, pattern) => (text || '').split(/[,;·/\n]|แต่|และ/)
    .some(part => pattern.test(part.split(/ไม่|ไร้|ห้าม|ปราศจาก/)[0]));
  function score(r) {
    if (closed(r)) return null;
    const mood = S.get().mood;
    const weights = {};
    for (const w of [...(mood?.moods || []).map(id => D.MOOD_W[id]), mood?.boosts])
      for (const [k,v] of Object.entries(w || {})) if (r[k] != null) weights[k] = (weights[k] || 0) + v;
    const keys = Object.keys(weights).filter(k => weights[k]);
    if (keys.length) return {label:'Match', pct:Math.round(CM.engine.weightsScore(r,weights)*100),
      why:'เทียบ Mood ที่เลือกกับ Café DNA ที่มีข้อมูล · ' + keys.map(k => D.DIM_TH[k]).join(' · ')};
    // Count documented matches only. A missing signal says nothing about quality.
    const signals = {
      coffee: positive(r[9], /^(coffee_shop|coffee_roastery|coffee)$|ร้านกาแฟ/) || positive(r[22], /โรงคั่วกาแฟ|กาแฟนม/),
      focus: r[27] && /^(เหมาะ|มีพื้นที่)/.test(r[27]),
      photo: positive(r.spot, /\S/), relax: positive(r[23], /เงียบ|ร่มรื่น/), cozy: positive(r[23], /อบอุ่น/),
      social: positive(r[24], /เพื่อน|กลุ่ม/), alone: positive(r[24], /คนเดียว/), creative: positive(r[24], /สร้างสรรค์/)
    };
    const selected = mood?.moods || [];
    const hits = selected.filter(id => signals[id]);
    if (hits.length) return {label:'ตรง Mood',pct:Math.round(hits.length*100/selected.length),
      why:'มีข้อมูลรองรับ ' + hits.length + ' จาก ' + selected.length + ' Mood ที่เลือก · ' + hits.map(id => D.MOODS.find(m => m.id === id).th).join(' · ')};
    const known = [r[6],r[7],r[11],r[12],r[13],r[22] || r[23],r[25],r[28],r.spot,r[21]].filter(Boolean).length;
    return {label:'ข้อมูลร้าน',pct:known*10,why:(selected.length ? 'Match · ยังไม่พบข้อมูลที่ตรงกับ Mood นี้' : 'เลือก Mood ที่หน้า Home เพื่อเทียบกับร้านนี้') +
      ' · มีข้อมูล ' + known + ' จาก 10 รายการ'};
  }
  function gauge(s,size) {
    if (!s) return '';
    return '<div class="cat-gauge">' + CM.catalogUI.ring(s.pct,size) + '<small>' + s.label + '</small></div>';
  }
  function meta(r) {
    const gps = S.get().location;
    const dist = gps.source === 'gps' && r[7] ? CM.engine.distKm(gps,{lat:+r[7],lon:+r[8]}).toFixed(1) + ' กม.' : '';
    return [r[4],r[3],dist,r[11]].filter(Boolean).join(' · ');
  }
  function card(c, edit = false) {
    const {esc} = CM.catalogUI, r = c.r;
    const url = edit ? '#/dev/catalog-' + r[0] : '#/cafe/' + c.id;
    return '<a class="row-card cat-row" href="' + url + '"><div class="thumb">' + CM.art.coverArt(c) + '</div>' +
      '<div class="rc-body"><h3>' + esc(c.name) + '</h3><p class="meta">' + I('pin',13) + esc(meta(r)) + '</p><p class="why">' +
      esc(r[22] || r[23] || r[12] || r[13] || types[r[9]] || r[9] || missing) + '</p></div>' + gauge(score(r),52) +
      '<div class="rc-tags"><span class="badge">' + esc(r[34] || missing) + '</span>' +
      (edit ? '<span class="badge ok">แก้ไขข้อมูล</span>' : r[25] ? '<span class="badge">Wi-Fi · ' + esc(r[25]) + '</span>' : '') + '</div></a>';
  }
  function detail(c) {
    const {esc,cover,meter,ring} = CM.catalogUI, r = c.r, s = score(r);
    const text = v => esc(v || missing);
    const link = (url,label) => /^https?:\/\//i.test(url || '') ? '<a target="_blank" rel="noopener noreferrer" href="' + esc(url) + '">' + esc(label) + '</a>' : '';
    const section = (icon,title,body) => '<h2 class="sec-title">' + I(icon,20) + title + '</h2>' + body;
    const box = v => '<div class="card">' + text(v) + '</div>';
    const list = obj => '<ul class="fac card">' + Object.entries(obj).map(([k,label]) => '<li><b>' + label + '</b><span>' + text(r[k]) + '</span></li>').join('') + '</ul>';
    const rating = r[21] ? Number(r[21]).toFixed(1) : missing;
    const hidden = r[21] && +r[20] > 0 && r.repeat != null ? CM.engine.hiddenInfo({rating:+r[21],reviews:+r[20],repeat:r.repeat/100}) : null;
    const links = [[15,'Facebook'],[16,'Instagram'],[17,'TikTok'],[18,'เว็บไซต์'],[33,'ต้นทาง'],[37,'ข้อมูลเสริม'],['source','อ้างอิงเพิ่มเติม']].flatMap(([k,label]) =>
      (r[k] || '').split(' | ').map(url => link(url,label) || esc(url))).filter(Boolean);
    const drinks = c.drinks.map(d => '<li class="drink-row"><span class="dr-art">' +
      CM.art.drinkArt({temp:/เย็น|ice|cold/i.test(d.name)?'iced':'hot',colors:c.palette}) + '</span><b>' + esc(d.name) + '</b></li>').join('');
    return cover(c,'#/discover') + '<section class="pad cafe rise cat-profile"><div class="cafe-head"><div><h1 class="cafe-name">' + esc(c.name) +
      '</h1><p class="meta">' + I('pin',14) + esc(meta(r)) + '</p><p class="meta">' + I('star',14,'ic-fill gold') +
      'Wongnai · ' + rating + (r[20] ? ' (' + esc(r[20]) + ' รีวิว)' : '') + '</p></div>' + gauge(s,64) + '</div>' +
      '<div class="badges"><span class="badge">' + text(r[34]) + '</span><span class="badge">' + I('clock',14) + text(r[13]) + '</span></div>' +
      (r[22] || r[23] ? '<p class="tagline">“' + text(r[22] || r[23]) + '”</p>' : '') +
      (CM.dev.isDev() ? '<a class="btn ghost" href="#/dev/catalog-' + r[0] + '">แก้ไขข้อมูลร้าน</a>' : '') +
      (s ? section('sparkles','ทำไมถึงเหมาะกับวันนี้','<div class="card"><p>' + text(s.why) + '</p><p class="meta">เหมาะกับ · ' + text(r[24]) + '</p></div>') : '') +
      list({pick:'First-time pick',owner:'Owner’s pick',live:'ข้อมูลจากร้าน',quest:'กิจกรรม',stamp:'บัตรสะสมแต้ม'}) +
      section('pin','การเดินทาง & ที่จอด',list({6:'ที่อยู่',travel:'การเดินทาง',28:'รถยนต์',moto:'มอเตอร์ไซค์'})) +
      section('clock','คนไปกี่โมงบ่อย',box(r.busy)) +
      section('coffee','Coffee & Drinks', (r.brand && !r[12] ? '<p class="meta">' + link(r.menuUrl,'เมนูจากแบรนด์') + ' · กรุณาตรวจสอบกับสาขา</p>' : '') +
        (drinks ? '<ul class="drinks card">' + drinks + '</ul>' : box()) ) +
      section('sparkles','Café DNA','<div class="card meters">' + dna.map(k => r[k] != null ? meter(D.DIM_TH[k],+r[k]) :
        '<div class="meter"><span>' + D.DIM_TH[k] + '</span><span class="muted cat-missing">' + missing + '</span></div>').join('') + '</div>') +
      section('camera','Best Photo Spots',list({31:'วิว',spot:'มุมถ่ายรูป',time:'Best time',tip:'เคล็ดลับ'})) +
      section('info','Facilities',list(facilities)) + CM.plus.noteBlock(c) +
      section('lock','ความลับของร้าน',r.secret ? '<details class="card"><summary>เปิดดูความลับ</summary>' + text(r.secret) + '</details>' : box()) +
      section('gem','Hidden Score',hidden ? '<div class="card hidden-card">' + ring(hidden.score,64,'gemring') + '<p>' + esc(hidden.why) + '</p></div>' : box()) +
      section('info','ข้อมูลร้านและที่มา',list({5:'ตำบล / แขวง',9:'ประเภท',10:'กาแฟ',11:'ราคา',14:'วันหยุด',23:'บรรยากาศ',35:'หลักฐานสถานะ',36:'วันที่หลักฐาน'}) +
        '<details class="card"><summary>พิกัดและแหล่งข้อมูล</summary>' + list({7:'ละติจูด',8:'ลองจิจูด',32:'ตรวจข้อมูล',38:'ข้อมูลขัดแย้ง',39:'วันที่เปิดตามแหล่ง',40:'Overture GERS ID',41:'ผู้จัดทำ',42:'สัญญาอนุญาต',43:'แก้ไขล่าสุด'}) + '</details>' +
        '<div class="cat-links">' + links.join('') + '<a href="catalog/credits.txt" target="_blank" rel="noopener">เครดิตข้อมูล</a></div>') +
      '<div class="spacer"></div></section>' + (s && r[7] && r[8] ? '<div class="cta-bar cta-2"><a class="btn ghost" href="#/map/' + r[0] + '">' +
        I('map',18) + 'ดูบน Map</a><a class="btn primary" target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&amp;query=' +
        encodeURIComponent(r[7] + ',' + r[8]) + '">' + I('navigation',18) + 'นำทาง</a></div>' : '');
  }

  function editor(c,root) {
    if (!CM.dev.isDev()) return;
    const {esc,backBtn} = CM.catalogUI;
    const numeric = {20:100000000,21:5,repeat:100,...Object.fromEntries(D.DIMS.map(d => [d,10]))};
    const groups = Object.entries(fields).map(([title,items],i) => '<details class="card"' + (i ? '' : ' open') + '><summary>' + title + '</summary>' +
      Object.entries(items).map(([k,label]) => {
        const value = esc(c.r[k] ?? '');
        if (['6','12','22','23','24','31'].includes(k) || /[\r\n]/.test(value))
          return '<label class="cat-query">' + label + '<textarea name="' + k + '" maxlength="800" placeholder="' + missing + '">' + value + '</textarea></label>';
        const attrs = numeric[k] ? 'type="number" min="0" max="' + numeric[k] + '" step="' + (k === '21' ? 'any' : '1') + '"' :
          k === 'source' ? 'type="url" pattern="https?://.+"' : 'type="text"';
        return '<label class="cat-query">' + label + '<input name="' + k + '" ' + attrs + ' value="' + value + '" maxlength="800" placeholder="' + missing + '"></label>';
      }).join('') + '</details>').join('');
    root.innerHTML = '<header class="hero-top compact">' + backBtn('#/dev/catalog') + '<h1 class="display sm">' + esc(c.name) + '</h1><p>' + esc(c.area) +
      '</p></header><form class="pad cat-editor"><p>เว้นว่างเมื่อยังไม่พบข้อมูล · บันทึกบนเครื่องนี้ก่อนส่งออก content.js</p>' + groups +
      '<p role="status"></p><button class="btn primary">บันทึกข้อมูลร้าน</button><a class="btn ghost" href="#/cafe/' + c.id + '">ดูหน้าร้าน</a></form>';
    const form = root.querySelector('form');
    const published = profile(c.row, {}).r;
    let initial = new FormData(form);
    form.addEventListener('invalid', e => { e.target.closest('details').open = true; }, true);
    form.onsubmit = e => {
      e.preventDefault();
      if (!CM.dev.isDev()) return;
      const dev = S.get().dev, prev = dev.catalog || {}, changes = {...prev[c.key]};
      const inputs = new FormData(form);
      for (const [k,raw] of inputs) {
        if (raw === initial.get(k)) continue;
        const value = raw.trim();
        if (value === String(published[k] ?? '')) delete changes[k];
        else changes[k] = value || null;
      }
      dev.catalog = {...prev};
      if (Object.keys(changes).length) dev.catalog[c.key] = changes;
      else delete dev.catalog[c.key];
      const saved = S.save();
      if (!saved) dev.catalog = prev;
      else initial = inputs;
      form.querySelector('[role=status]').textContent = saved ? 'บันทึกแล้ว · ส่งออก content.js ที่หลังบ้านเพื่อเผยแพร่' : 'บันทึกไม่สำเร็จ กรุณาตรวจพื้นที่ว่าง';
    };
  }
  function saved(id) {
    const row = S.get().catalogSaved?.[id];
    return row && /^th-[1-9]\d*$/.test(id) && id === 'th-' + row[0] ? profile(row) : null;
  }
  function remember(id) {
    const c = CM.catalog.current;
    if (c?.id !== id) return;
    (S.get().catalogSaved ||= {})[id] = c.row;
    return c;
  }
  CM.catalog = {types,profile,closed,card,detail,editor,saved,remember};
})();

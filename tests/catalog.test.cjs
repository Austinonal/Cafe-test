const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {gunzipSync} = require('node:zlib');
const dir = join(__dirname, '../catalog');
const index = JSON.parse(readFileSync(join(dir, 'index.json')));
const ids = new Set();
const keys = new Set();
const state = {dev:{catalog:{}}};
global.window = global;
global.CM = {store:{get:() => state},content:{catalog:{}}};
require('../js/data.js');
require('../js/catalog-profile.js');
const points = readFileSync(join(dir, 'points.bin'));
assert.equal(points.length, index.total * 8);
let mapped = 0;
let districts = 0;
for (const [province, area] of Object.entries(index.provinces)) {
  const pack = readFileSync(join(dir, area.file));
  let end = 0;
  for (const [district, [offset, size, count]] of Object.entries(area.districts)) {
    assert.equal(offset,end);
    end = offset + size;
    const rows = JSON.parse(gunzipSync(pack.subarray(offset,end)));
    assert.equal(rows.length,count);
    for (const row of rows) {
      assert.equal(row[3],province);
      assert.equal(row[4],district);
      assert.ok(row[2] && !ids.has(row[0]));
      assert.equal(+row[0], ids.size + 1);
      const cafe = CM.catalog.profile(row);
      assert.ok(!keys.has(cafe.key), 'Shared edit key at ' + row[0]);
      keys.add(cafe.key);
      if (row[0] === '1') {
        assert.equal(cafe.r.work,undefined);
        CM.content.catalog[cafe.key] = {work:'5',spot:'Window'};
        state.dev.catalog[cafe.key] = {work:'8'};
        const edited = CM.catalog.profile(row);
        assert.equal(edited.r.work,'8');
        assert.equal(edited.r.spot,'Window');
        assert.equal(row.work,undefined);
      }
      if (row[0] === '10') assert.ok(cafe.r.menuUrl && !cafe.r[12]);
      if (row[0] === '100521') assert.ok(cafe.r.source && cafe.drinks.length);
      const lat = points.readInt32LE(ids.size * 8) / 1e6;
      const lon = points.readInt32LE(ids.size * 8 + 4) / 1e6;
      assert.ok(Math.abs(lat - (row[7] || 0)) < 0.000001 && Math.abs(lon - (row[8] || 0)) < 0.000001);
      if (lat || lon) {
        assert.ok(lat > 5 && lat < 21 && lon > 97 && lon < 106);
        mapped++;
      }
      ids.add(row[0]);
    }
    districts++;
  }
  assert.equal(end,pack.length);
}
assert.equal(ids.size,index.total);
assert.equal(ids.size,143352);
assert.equal(Object.keys(index.provinces).length,77);
assert.equal(districts,928);
assert.equal(mapped,141482);
console.log('Verified',ids.size,'cafés in',districts,'districts');

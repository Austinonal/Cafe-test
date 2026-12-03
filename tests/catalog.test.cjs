const assert = require('node:assert/strict');
const {readFileSync} = require('node:fs');
const {join} = require('node:path');
const {gunzipSync} = require('node:zlib');
const dir = join(__dirname, '../catalog');
const index = JSON.parse(readFileSync(join(dir, 'index.json')));
const ids = new Set();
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
console.log('Verified',ids.size,'cafés in',districts,'districts');

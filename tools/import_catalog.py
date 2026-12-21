"""Build the static district catalog from the Thailand-Cafe-Master.zip export."""
import csv
import gzip
import io
import json
import struct
import sys
import zipfile
from itertools import groupby
from pathlib import Path


def encode(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).encode()


def build_points(dest, manifest):
    # One pair of microdegrees per row, in the same order as the district packs.
    with (dest / "points.bin").open("wb") as out:
        for province in manifest["provinces"].values():
            pack = (dest / province["file"]).read_bytes()
            for offset, size, count in province["districts"].values():
                rows = json.loads(gzip.decompress(pack[offset:offset + size]))
                assert len(rows) == count
                for row in rows:
                    assert int(row["0"]) == out.tell() // 8 + 1
                    lat, lon = (round(float(row.get(k, 0)) * 1e6) for k in ("7", "8"))
                    out.write(struct.pack("<ii", lat, lon))


def build(source, dest):
    dest.mkdir(exist_ok=True, parents=True)
    with zipfile.ZipFile(source) as archive:
        (dest / "credits.txt").write_bytes(archive.read("แหล่งข้อมูลและการใช้งาน.txt"))
        with archive.open("Thailand-Cafe-Master.csv") as stream:
            reader = csv.reader(io.TextIOWrapper(stream, encoding="utf-8-sig", newline=""))
            fields = next(reader)
            assert fields[:5] == ["ลำดับ", "ภาค", "ชื่อร้าน", "จังหวัด", "อำเภอ/เขต"]
            provinces = {}
            total = 0
            for p, rows in groupby(reader, key=lambda r: r[3]):
                assert p not in provinces
                filename = f"p{len(provinces)+1:02}.bin"
                districts = {}
                with (dest / filename).open("wb") as pack:
                    for d, group in groupby(rows, key=lambda r: r[4]):
                        assert d not in districts
                        records = []
                        for row in group:
                            assert len(row) == len(fields) and row[2]
                            records.append({i: v for i, v in enumerate(row) if v != "ไม่พบข้อมูล"})
                        block = gzip.compress(encode(records), compresslevel=6, mtime=0)
                        districts[d] = [pack.tell(), len(block), len(records)]
                        pack.write(block)
                        total += len(records)
                provinces[p] = {"file": filename, "districts": districts}
    manifest = {"fields": fields, "total": total, "provinces": provinces}
    (dest / "index.json").write_bytes(encode(manifest))
    build_points(dest, manifest)


if __name__ == "__main__":
    build(sys.argv[1], Path(__file__).resolve().parents[1] / "catalog")

import { createRequire } from 'node:module';
import zlib from 'node:zlib';
import assert from 'node:assert/strict';

const require = createRequire(import.meta.url);
const D = require('../src/core.js');

export function readZip(buf) {
  const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  const end = buf.length - 22;
  assert.equal(dv.getUint32(end, true), 0x06054b50);
  const count = dv.getUint16(end + 10, true);
  let off = dv.getUint32(end + 16, true);
  const files = {};
  for (let i = 0; i < count; i++) {
    assert.equal(dv.getUint32(off, true), 0x02014b50);
    const crc = dv.getUint32(off + 16, true);
    const size = dv.getUint32(off + 24, true);
    const nlen = dv.getUint16(off + 28, true);
    const lho = dv.getUint32(off + 42, true);
    const name = new TextDecoder().decode(buf.subarray(off + 46, off + 46 + nlen));
    assert.equal(dv.getUint32(lho, true), 0x04034b50);
    const lnlen = dv.getUint16(lho + 26, true);
    const data = buf.subarray(lho + 30 + lnlen, lho + 30 + lnlen + size);
    assert.equal(zlib.crc32 ? zlib.crc32(data) : D.crc32(data), crc, name);
    files[name] = data;
    off += 46 + nlen;
  }
  return files;
}

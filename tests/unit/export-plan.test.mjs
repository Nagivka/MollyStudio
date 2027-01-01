import test from 'node:test';
import assert from 'node:assert/strict';
import {safeFileStem} from '../../src/renderer/js/core/FileNames.mjs';
import {createExportArchive,crc32} from '../../src/renderer/js/graphics/ExportArchive.mjs';

test('export filenames are safe on Windows',()=>{
    assert.equal(safeFileStem('CON'),'_CON');assert.equal(safeFileStem('../a:b?. '),'.._a_b_');
    assert.equal(safeFileStem('...'),'image');
});

test('ZIP headers, UTF-8 names, offsets and CRCs describe their exact stored bytes',()=>{
    const data=new TextEncoder().encode('123456789');assert.equal(crc32(data),0xcbf43926);
    const archive=createExportArchive([{name:'префикс.png',data},{name:'manifest.json',data:'{}'}]),view=new DataView(archive.buffer);
    assert.equal(view.getUint32(0,true),0x04034b50);assert.equal(view.getUint16(6,true),0x800);
    assert.equal(view.getUint32(14,true),0xcbf43926);const length=view.getUint16(26,true);
    assert.equal(new TextDecoder().decode(archive.slice(30,30+length)),'префикс.png');
    const end=archive.length-22;assert.equal(view.getUint32(end,true),0x06054b50);assert.equal(view.getUint16(end+10,true),2);
    assert.equal(view.getUint32(view.getUint32(end+16,true),true),0x02014b50);
    assert.throws(()=>createExportArchive([{name:'../bad',data}]),/имя/);
    assert.throws(()=>createExportArchive([{name:'A',data},{name:'a',data}]),/имя/);
});

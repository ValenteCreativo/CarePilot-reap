import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePesos,equalShares } from '../src/components/finance/amounts';
import { providerQrImage } from '../src/components/finance/api';
test('Los gastos se dividen en centavos exactos, sin perder el remanente',()=>{
 for(const total of [1,2,3,4502,10001,99999999]){const shares=equalShares(total,['ana','luis','maria']);assert.equal(shares.reduce((sum,s)=>sum+s.amountMinor,0),total);assert.ok(Math.max(...shares.map(s=>s.amountMinor))-Math.min(...shares.map(s=>s.amountMinor))<=1);}
 assert.deepEqual(equalShares(4502,['ana','luis','maria']).map(s=>s.amountMinor),[1501,1501,1500]);
});
test('Montos ambiguos o con más de dos decimales no pueden autorizar una aportación',()=>{
 assert.equal(parsePesos('100.01'),10001);assert.equal(parsePesos('0.01'),1);for(const input of ['0','-1','1e3','1,000.00','1.001','Infinity','1000001'])assert.equal(parsePesos(input),null);
 assert.throws(()=>equalShares(100,['ana','ana']));
});
test('La interfaz no convierte enlaces externos ni contenido activo en una imagen QR',()=>{
 assert.equal(providerQrImage('https://example.invalid/qr.png'),null);assert.equal(providerQrImage('data:image/svg+xml,<svg onload=alert(1)>'),null);assert.equal(providerQrImage(null),null);
});

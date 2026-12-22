import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import ganache from 'ganache';
import { BrowserProvider, ContractFactory, ZeroAddress } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { compile, root } from '../scripts/compile.mjs';

let rpc, provider, buyer1, buyer2, supplier, stranger, app, now, keepAlive, db;
before(async () => {
  keepAlive = setInterval(() => {}, 1000);
  db = fs.mkdtempSync(path.join(root, '.test-db-'));
  rpc = ganache.provider({ database: { dbPath: db }, logging: { quiet: true }, chain: { hardfork: 'shanghai' } });
  provider = new BrowserProvider(rpc);
  provider.pollingInterval = 10;
  buyer1 = await provider.getSigner(0);
  buyer2 = await provider.getSigner(1);
  supplier = await provider.getSigner(2);
  stranger = await provider.getSigner(3);
  const { contract } = compile();
  app = await new ContractFactory(contract.abi, contract.evm.bytecode.object, buyer1).deploy();
  await app.waitForDeployment();
  now = Number((await rpc.request({method:'eth_getBlockByNumber', params:['latest', false]})).timestamp);
});
after(async () => {
  try { await provider?.destroy(); await rpc?.disconnect(); }
  finally { clearInterval(keepAlive); if (db?.startsWith(path.join(root, '.test-db-'))) fs.rmSync(db, {recursive:true, force:true}); }
});
async function create(target = 2, deadline = now + 3600) {
  await (await app.createCampaign('Power banks', supplier.address, 1000, target, deadline)).wait();
  return app.campaignCount();
}
async function fails(promise, name) {
  await assert.rejects(promise, e => { assert.equal(app.interface.parseError(e.data)?.name, name); return true; });
}
test('invalid terms and unknown campaigns are rejected', async () => {
  await fails(app.createCampaign.staticCall('', supplier.address, 1, 1, now + 60), 'InvalidTerms');
  await fails(app.createCampaign.staticCall('x', ZeroAddress, 1, 1, now + 60), 'InvalidTerms');
  await fails(app.createCampaign.staticCall('x', supplier.address, 0, 1, now + 60), 'InvalidTerms');
  await fails(app.createCampaign.staticCall('x', supplier.address, 1, 0, now + 60), 'InvalidTerms');
  await fails(app.createCampaign.staticCall('x', supplier.address, 1, 1, now - 1), 'InvalidTerms');
  await fails(app.join.staticCall(0, {value: 1000}), 'InvalidCampaign');
});
test('each address can join once for the exact price', async () => {
  const id = await create();
  await fails(app.join.staticCall(id, {value: 999}), 'WrongAmount');
  await (await app.join(id, {value:1000})).wait();
  await fails(app.join.staticCall(id, {value:1000}), 'AlreadyJoined');
  assert.equal((await app.campaigns(id)).funded, 1n);
  await fails(app.connect(supplier).withdraw.staticCall(id), 'Closed');
  await fails(app.refund.staticCall(id), 'NotRefundable');
});
test('full campaign pays only the fixed supplier once, and cannot be refunded', async () => {
  const id = await create();
  await (await app.join(id, {value:1000})).wait();
  await (await app.connect(buyer2).join(id, {value:1000})).wait();
  await fails(app.connect(stranger).join.staticCall(id, {value:1000}), 'Closed');
  await fails(app.connect(stranger).withdraw.staticCall(id), 'NotSupplier');
  const before = BigInt(await rpc.request({method:'eth_getBalance', params:[supplier.address,'latest']}));
  const receipt = await (await app.connect(supplier).withdraw(id)).wait();
  const afterBalance = BigInt(await rpc.request({method:'eth_getBalance', params:[supplier.address,'latest']}));
  assert.equal(afterBalance + receipt.gasUsed * receipt.gasPrice - before, 2000n);
  assert.equal((await app.campaigns(id)).paid, true);
  await fails(app.connect(supplier).withdraw.staticCall(id), 'Closed');
  await fails(app.refund.staticCall(id), 'NotRefundable');
});
test('expired underfunded campaigns allow each buyer one refund only', async () => {
  const originalBalance = BigInt(await rpc.request({method:'eth_getBalance',params:[await app.getAddress(),'latest']}));
  const id = await create(3, now + 7200);
  await (await app.join(id, {value:1000})).wait();
  await (await app.connect(buyer2).join(id, {value:1000})).wait();
  await rpc.request({method:'evm_setTime', params:[(now + 7200) * 1000]});
  await rpc.request({method:'evm_mine',params:[]});
  await fails(app.connect(stranger).join.staticCall(id, {value:1000}), 'Closed');
  await fails(app.connect(stranger).refund.staticCall(id), 'NotRefundable');
  await fails(app.connect(supplier).withdraw.staticCall(id), 'Closed');
  const bal = BigInt(await rpc.request({method:'eth_getBalance',params:[buyer1.address,'latest']}));
  const receipt = await (await app.refund(id)).wait();
  const end = BigInt(await rpc.request({method:'eth_getBalance',params:[buyer1.address,'latest']}));
  assert.equal(end + receipt.gasUsed * receipt.gasPrice - bal, 1000n);
  await fails(app.refund.staticCall(id), 'NotRefundable');
  await (await app.connect(buyer2).refund(id)).wait();
  assert.equal(BigInt(await rpc.request({method:'eth_getBalance',params:[await app.getAddress(),'latest']})), originalBalance);
});

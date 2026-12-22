import ganache from 'ganache';
import { BrowserProvider, ContractFactory, parseEther } from 'ethers';
import fs from 'node:fs';
import path from 'node:path';
import { compile, root } from './compile.mjs';

const keepAlive = setInterval(() => {}, 1000);
const db = fs.mkdtempSync(path.join(root, '.test-db-'));
const rpc = ganache.provider({ database: {dbPath: db}, logging: {quiet: true}, chain: {hardfork: 'shanghai'} });
const provider = new BrowserProvider(rpc);
provider.pollingInterval = 10;
try {
  const alice = await provider.getSigner(0), bob = await provider.getSigner(1), supplier = await provider.getSigner(2);
  const {contract} = compile();
  const app = await new ContractFactory(contract.abi, contract.evm.bytecode.object, alice).deploy();
  await app.waitForDeployment();
  const now = Number((await rpc.request({method:'eth_getBlockByNumber',params:['latest',false]})).timestamp);
  const price = parseEther('1');
  console.log('BULKTOGETHER — LOCAL DEMO (pretend money; no testnet transactions)');
  console.log('\nA group order succeeds:');
  await (await app.createCampaign('Power banks', supplier.address, price, 2, now + 3600)).wait();
  await (await app.join(1, {value:price})).wait();
  console.log('  Alice joins: 1 of 2 funded');
  await (await app.connect(bob).join(1, {value:price})).wait();
  console.log('  Bob joins: 2 of 2 funded');
  await (await app.connect(supplier).withdraw(1)).wait();
  console.log('  Supplier withdraws 2 pretend MON');
  console.log('\nA group order fails:');
  await (await app.createCampaign('Water bottles', supplier.address, price, 2, now + 7200)).wait();
  await (await app.join(2, {value:price})).wait();
  console.log('  Alice joins: 1 of 2 funded');
  await rpc.request({method:'evm_setTime',params:[(now + 7200) * 1000]});
  await rpc.request({method:'evm_mine',params:[]});
  await (await app.refund(2)).wait();
  console.log('  Deadline passes; Alice claims back 1 pretend MON');
  console.log('\nDelivery, actual prices and supplier identity are not verified in this demo.');
} finally {
  await provider.destroy();
  await rpc.disconnect();
  clearInterval(keepAlive);
  if (db.startsWith(path.join(root, '.test-db-'))) fs.rmSync(db, {recursive:true, force:true});
}

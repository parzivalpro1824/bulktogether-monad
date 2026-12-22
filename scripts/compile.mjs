import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import solc from 'solc';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
export function compile() {
  const sources = {};
  function collect(name, filename) {
    if (sources[name]) return;
    const content = fs.readFileSync(filename, 'utf8');
    sources[name] = { content };
    for (const match of content.matchAll(/import\s+(?:[^;]*?from\s+)?["']([^"']+)["'];/g)) {
      const imported = match[1];
      const resolved = imported.startsWith('.') ? path.posix.normalize(path.posix.join(path.posix.dirname(name), imported)) : imported;
      collect(resolved, path.join(root, resolved.startsWith('@') ? 'node_modules' : '', resolved));
    }
  }
  collect('contracts/src/BulkTogether.sol', path.join(root, 'contracts/src/BulkTogether.sol'));
  const input = { language: 'Solidity', sources, settings: {
    optimizer: { enabled: true, runs: 200 }, evmVersion: 'shanghai',
    outputSelection: { '*': { '*': ['abi', 'evm.bytecode.object', 'metadata'] } }
  } };
  const output = JSON.parse(solc.compile(JSON.stringify(input)));
  const errors = (output.errors ?? []).filter(e => e.severity === 'error');
  if (errors.length) throw new Error(errors.map(e => e.formattedMessage).join('\n'));
  const contract = output.contracts['contracts/src/BulkTogether.sol'].BulkTogether;
  return { input, contract, compilerVersion: `v${solc.version().split('.Emscripten')[0]}` };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const result = compile();
  fs.mkdirSync(path.join(root, 'artifacts'), { recursive: true });
  fs.writeFileSync(path.join(root, 'artifacts/BulkTogether.json'), JSON.stringify(result, null, 2));
  fs.writeFileSync(path.join(root, 'artifacts/standard-input.json'), JSON.stringify(result.input, null, 2));
  console.log(`Compiled BulkTogether with ${result.compilerVersion}`);
}

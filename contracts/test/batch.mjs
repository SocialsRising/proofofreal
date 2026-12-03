// EARLY Batch Send: compile (solc 0.8.28, optimizer 200, cancun), test on an in-process EVM, then write the app's artifacts.
// Run from a folder with the tools from contracts/README.md:  node batch.mjs <repo>
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { createVM, runTx } from "@ethereumjs/vm";
import { createLegacyTx } from "@ethereumjs/tx";
import { Common, Mainnet, Hardfork } from "@ethereumjs/common";
import { Account, createAddressFromPrivateKey, createAddressFromString, hexToBytes, bytesToHex } from "@ethereumjs/util";
import { encodeFunctionData, decodeFunctionResult, decodeErrorResult, encodeDeployData, getContractAddress, keccak256, toHex } from "viem";
const require = createRequire(import.meta.url);
const solc = require("solc");

const repo = process.argv[2];
const here = path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
const EXTRA = `pragma solidity 0.8.28;
contract Rejecter { }
contract Hungry { receive() external payable { assembly { return(0, 100000) } } }`;
const input = {
  language: "Solidity",
  sources: {
    "EarlyBatchSend.sol": { content: fs.readFileSync(path.join(repo, "contracts/EarlyBatchSend.sol"), "utf8") },
    "Mocks.sol": { content: fs.readFileSync(path.join(repo, "contracts/test/Mocks.sol"), "utf8") },
    "Extra.sol": { content: EXTRA },
  },
  settings: { optimizer: { enabled: true, runs: 200 }, evmVersion: "cancun", outputSelection: { "*": { "*": ["abi", "evm.bytecode.object", "evm.deployedBytecode.object"] } } },
};
const out = JSON.parse(solc.compile(JSON.stringify(input)));
for (const e of out.errors ?? []) if (e.severity === "error") { console.log(e.formattedMessage); process.exit(1); }
const B = {};
for (const cs of Object.values(out.contracts)) for (const [name, c] of Object.entries(cs)) B[name] = { abi: c.abi, bytecode: "0x" + c.evm.bytecode.object, deployed: "0x" + c.evm.deployedBytecode.object };

const common = new Common({ chain: Mainnet, hardfork: Hardfork.Cancun });
const vm = await createVM({ common });
async function user(i) {
  const pk = hexToBytes(`0x${(i + 1).toString(16).padStart(64, "0")}`);
  const addr = createAddressFromPrivateKey(pk);
  await vm.stateManager.putAccount(addr, new Account(0n, 10n ** 24n));
  return { pk, addr, hex: addr.toString() };
}
const errAbi = Object.values(B).flatMap((c) => c.abi).filter((x) => x.type === "error");
async function exec(from, to, data, value = 0n) {
  const acct = await vm.stateManager.getAccount(from.addr);
  const tx = createLegacyTx({ nonce: acct.nonce, gasPrice: 10n, gasLimit: 30_000_000n, value, to: to ? createAddressFromString(to) : undefined, data: hexToBytes(data) }, { common }).sign(from.pk);
  const r = await runTx(vm, { tx, skipBlockGasLimitValidation: true });
  let revert = null;
  if (r.execResult.exceptionError) {
    const ret = bytesToHex(r.execResult.returnValue);
    try { const d = decodeErrorResult({ abi: errAbi, data: ret }); revert = d.errorName + (d.args?.length ? `(${d.args.join(",")})` : ""); } catch { revert = r.execResult.exceptionError.error; }
  }
  return { ok: !r.execResult.exceptionError, revert, created: r.createdAddress?.toString(), gas: r.totalGasSpent };
}
const deploy = async (from, name) => (await exec(from, null, encodeDeployData({ abi: B[name].abi, bytecode: B[name].bytecode }))).created;
const call = (from, to, name, fn, args, value) => exec(from, to, encodeFunctionData({ abi: B[name].abi, functionName: fn, args }), value);
async function read(to, name, fn, args = []) {
  const r = await vm.evm.runCall({ to: createAddressFromString(to), data: hexToBytes(encodeFunctionData({ abi: B[name].abi, functionName: fn, args })) });
  return decodeFunctionResult({ abi: B[name].abi, functionName: fn, data: bytesToHex(r.execResult.returnValue) });
}
const bal = async (a) => (await vm.stateManager.getAccount(createAddressFromString(a)))?.balance ?? 0n;

let pass = 0, fail = 0;
const check = (name, cond, extra = "") => { if (cond) pass++; else fail++; console.log(`${cond ? "ok  " : "FAIL"} ${name}${extra ? ` (${extra})` : ""}`); };

const alice = await user(0), bob = await user(1);
const batch = await deploy(alice, "EarlyBatchSend");
const tok = await deploy(alice, "MockToken");
const noret = await deploy(alice, "NoReturnToken");
const falsy = await deploy(alice, "FalseToken");
const rejecter = await deploy(alice, "Rejecter");
const hungry = await deploy(alice, "Hungry");
const rcpt = Array.from({ length: 200 }, (_, i) => `0x${(0xb0000 + i).toString(16).padStart(40, "0")}`);
const amts = rcpt.map((_, i) => BigInt(i + 1) * 10n ** 18n);
const total = amts.reduce((a, b) => a + b, 0n);

await call(alice, tok, "MockToken", "mint", [alice.hex, total * 2n]);
let r = await call(alice, batch, "EarlyBatchSend", "sendToken", [tok, rcpt, amts]);
check("no approval: whole batch reverts", !r.ok && r.revert.startsWith("TransferFailed(0)"), r.revert);
await call(alice, tok, "MockToken", "approve", [batch, total - 1n]);
r = await call(alice, batch, "EarlyBatchSend", "sendToken", [tok, rcpt, amts]);
check("approval 1 wei short: reverts at the last row", !r.ok && r.revert === "TransferFailed(199)", r.revert);
check("nothing moved after a failed batch", (await read(tok, "MockToken", "balanceOf", [rcpt[0]])) === 0n);
await call(alice, tok, "MockToken", "approve", [batch, total]);
r = await call(alice, batch, "EarlyBatchSend", "sendToken", [tok, rcpt, amts]);
check("200 rows in one tx", r.ok, `gas ${r.gas}`);
check("first recipient paid", (await read(tok, "MockToken", "balanceOf", [rcpt[0]])) === amts[0]);
check("last recipient paid", (await read(tok, "MockToken", "balanceOf", [rcpt[199]])) === amts[199]);
check("sender debited exactly", (await read(tok, "MockToken", "balanceOf", [alice.hex])) === total);
check("allowance used up", (await read(tok, "MockToken", "allowance", [alice.hex, batch])) === 0n);
check("contract holds nothing", (await read(tok, "MockToken", "balanceOf", [batch])) === 0n);
r = await call(bob, batch, "EarlyBatchSend", "sendToken", [tok, [bob.hex], [1n]]);
check("bob can't spend alice's tokens (pulls only from caller)", !r.ok, r.revert);
r = await call(alice, batch, "EarlyBatchSend", "sendToken", [tok, rcpt.slice(0, 2), amts.slice(0, 1)]);
check("length mismatch", !r.ok && r.revert === "LengthMismatch", r.revert);
r = await call(alice, batch, "EarlyBatchSend", "sendToken", [bob.hex, [bob.hex], [1n]]);
check("not a token (no code)", !r.ok && r.revert === "NotAToken", r.revert);
await call(alice, noret, "NoReturnToken", "mint", [alice.hex, 100n]);
await call(alice, noret, "NoReturnToken", "approve", [batch, 100n]);
r = await call(alice, batch, "EarlyBatchSend", "sendToken", [noret, [bob.hex, rcpt[0]], [60n, 40n]]);
check("token that returns nothing works", r.ok && (await read(noret, "NoReturnToken", "balanceOf", [bob.hex])) === 60n, r.revert ?? "");
await call(alice, falsy, "FalseToken", "mint", [alice.hex, 100n]);
r = await call(alice, batch, "EarlyBatchSend", "sendToken", [falsy, [bob.hex], [1n]]);
check("token returning false fails the batch", !r.ok && r.revert === "TransferFailed(0)", r.revert);

const nat = rcpt.slice(0, 50), namt = nat.map((_, i) => BigInt(i + 1) * 10n ** 15n), ntot = namt.reduce((a, b) => a + b, 0n);
r = await call(alice, batch, "EarlyBatchSend", "sendNative", [nat, namt], ntot - 1n);
check("native: wrong value reverts", !r.ok && r.revert === "WrongValue", r.revert);
r = await call(alice, batch, "EarlyBatchSend", "sendNative", [nat, namt], ntot);
check("native: 50 rows", r.ok && (await bal(nat[49])) === namt[49], `gas ${r.gas}`);
check("native: contract keeps nothing", (await bal(batch)) === 0n);
r = await call(alice, batch, "EarlyBatchSend", "sendNative", [[bob.hex, rejecter], [1n, 1n]], 2n);
check("native: a rejecting recipient fails the batch", !r.ok && r.revert === "TransferFailed(1)", r.revert);
r = await call(alice, batch, "EarlyBatchSend", "sendNative", [[hungry], [5n]], 5n);
check("native: huge reply doesn't break it", r.ok, r.revert ?? `gas ${r.gas}`);
r = await call(alice, batch, "EarlyBatchSend", "sendNative", [[bob.hex], [0n]], 1n);
check("native: overpaying reverts", !r.ok && r.revert === "WrongValue", r.revert);

console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exit(1);

// Artifacts for the app: deployed once through the standard CREATE2 deployer, so the address is fixed by this code.
const PROXY = "0x4e59b44847b379578588920ca78fbf26c0b4956c";
const SALT = keccak256(toHex("early-batch-send-v1"));
const addr = getContractAddress({ from: PROXY, salt: SALT, bytecode: B.EarlyBatchSend.bytecode, opcode: "CREATE2" }).toLowerCase();
const src = `// GENERATED by contracts/test/batch.mjs from contracts/EarlyBatchSend.sol (solc 0.8.28, optimizer 200 runs, evm cancun). Do not edit by hand.
// Deployed once through the standard CREATE2 deployer (salt "early-batch-send-v1"), so its address is fixed by this exact code.
export const BATCH_SALT = "${SALT}" as const;
export const BATCH_SEND = "${addr}" as const;
export const BATCH_INITCODE = "${B.EarlyBatchSend.bytecode}" as const;
/** keccak256 of the contract's on-chain code: the app only uses a contract whose code matches exactly. */
export const BATCH_RUNTIME_HASH = "${keccak256(B.EarlyBatchSend.deployed)}" as const;
export const BATCH_ABI = ${JSON.stringify(B.EarlyBatchSend.abi)} as const;
`;
fs.writeFileSync(path.join(repo, "app/incubator/_lib/batchArtifacts.ts"), src);
console.log("wrote batchArtifacts.ts · address", addr, "· runtime", (B.EarlyBatchSend.deployed.length - 2) / 2, "bytes");

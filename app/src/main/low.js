'use strict';
// Processo filho: passa a vez para o jogo e responde às chamadas de host.js, uma de cada vez.
const os = require('os'); try { os.setPriority(os.constants.priority.PRIORITY_BELOW_NORMAL); } catch { /* segue na prioridade normal */ }
module.exports = run => { let last = Promise.resolve(); process.parentPort.on('message', ({ data: { n, op, a } }) => { last = last.then(async () => { try { process.parentPort.postMessage({ n, r: await run(op, a) }); } catch (e) { process.parentPort.postMessage({ n, e: String(e?.stack || e || '?') }); } }); }); };

'use strict';
const { contextBridge, ipcRenderer } = require('electron');
const CALL = ['init', 'settings', 'leagues', 'testKeys', 'paste', 'remodel', 'search', 'more', 'bulk', 'market', 'syncMarket', 'series', 'seriesOf', 'findItems', 'findStats', 'statList', 'categories', 'filters', 'bookmark', 'clearEvals', 'forget', 'chat', 'craft', 'itemInfo', 'keywords', 'update', 'updateCheck', 'updateAccept', 'updateLater', 'profit', 'profitCfg', 'profitScan', 'profitDeal', 'profitFind', 'profitBuilds', 'boots', 'bootsScan', 'stashOpen', 'stashGrid', 'stashRead', 'stashLock', 'stashSet', 'stashMarket', 'tradeUse', 'stashClear', 'nodes', 'node', 'dropPrice', 'scan', 'pickRegion', 'regionShot', 'regionTest', 'ritual', 'ritualFrom', 'ritualSet', 'ritualAdd', 'ritualMarket', 'regionSet', 'region', 'icons', 'pickLog', 'open', 'pin', 'hide', 'home', 'win'];
const ON = ['tab', 'settings', 'keyErrors', 'empty', 'item', 'refresh', 'market', 'evals', 'trades', 'scan', 'cards', 'kind', 'icons', 'leagues', 'netError', 'pinned', 'node', 'stashShot', 'profit', 'buildsWatch', 'boots', 'craft', 'update', 'alt', 'shift', 'use', 'stashRows', 'ritual', 'ritualRows'];
contextBridge.exposeInMainWorld('api', {
  call: async (ch, ...a) => { if (!CALL.includes(ch)) throw new Error('canal'); const r = await ipcRenderer.invoke(ch, ...a); if (r.err) { const e = new Error(r.err); throw e; } return r.ok; },
  on: (ch, f) => { if (ON.includes(ch)) ipcRenderer.on(ch, (_e, d) => f(d)); },
});

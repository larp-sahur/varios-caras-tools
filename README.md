# Vários Caras Tools

Overlay for Path of Exile 2 on Windows: price checks that pick the stats that matter most for the price and show what each one adds, item search with the trade site's filters, market history, full item cards (click a line to sort by it, Ctrl+click to add it to the search, compare items side by side with what your imported character is wearing), an in-game hotkey that compares the item under the mouse with your main character's gear, notifications when a new item matches a search, character import from poe.ninja (equipment, gems, skill tree, stats, a choice of main skill that also applies to item comparisons, DPS of each skill split by damage type, and equipment value estimate, and two characters compared side by side), a Building tab to plan builds with live numbers (calculated by the open source Path of Building 2 engine), a Regex tab that builds search texts for the stash and vendors and pastes them in the game, a Loot Filter tab that builds the game's item filter from [NeverSink's filter](https://github.com/NeverSinkDev/NeverSink-Filter-for-PoE2) (MIT; strictness levels, styles, per-rule look and item tiers, your own rules, a drop simulator, and saving to the game's folder), Temple Builder tab to plan the Vaal Temple turn by turn, with a hotkey that reads the Temple Console from the game ([Temple Solver](https://github.com/HonorCodes/a-temple-solver) by HonorCodes, MPL 2.0), Expedition Guide tab with the map, contents and rating of each rumor (based on the Expedition Cheatsheet by [Jestra1220](https://www.twitch.tv/Jestra1220)), a short guide to the mechanic and the value of every Remnant rune combination, Screenshare tab to show a window, with only its own sound, to up to 8 people by a code each person chooses once, with a chat, and watch up to 4 others at the same time, each in its own window if you want, with their codes saved under a tag (no account, only the group password), an Uninstall tab that runs a program's own uninstaller and then removes the files, registry entries, services and tasks it left behind, a Cleanup tab that finds files, shortcuts and registry entries left behind by uninstalled games and programs, plus old Roblox versions, temporary files and caches (files go to the Recycle Bin unless you choose to delete permanently, caches are always deleted permanently, registry entries are backed up first, and what it can’t identify is never selected for you), Profit Finder for item crafting (with a Base Finder for boots, helmets and body armours, and a Price swings list of exchange items, uniques and tablets whose price moves a lot, with a category for each piece type; equipment prices come from [poe.ninja](https://poe.ninja/poe2/economy), read once an hour by a GitHub job and saved to the `data` branch), crafting emulator (currencies, essences, alloys, emotions, catalysts, runes, reforging and corruption) and simulator, a Value Scanner that reads your stash, inventory, Ritual, Expedition and Well of Souls from the screen, with nothing to mark (uniques priced by the cheapest listings or by the last 10 sold the app has seen), Atlas loot, a count of people with the app open (it keeps a connection to the app's server without sending names, codes or game data, and can be turned off in Settings), and item tooltips you can lock with Alt, with keyword explanations while you hold Shift. English, with Portuguese as an option.

The app opens on a home screen. Hotkeys, alerts, the game log and price updates start only after you open the Path of Exile 2 tab, and stay on until you quit the app.

## Download

**[Download the Windows installer](https://github.com/larp-sahur/varios-caras-tools/releases/latest/download/Varios-Caras-Tools-Setup.exe)**, or see it on the [latest release page](https://github.com/larp-sahur/varios-caras-tools/releases/latest).

Baixe o instalador para Windows no link acima. The app isn't code-signed, so Windows SmartScreen may warn on the first install. After that, the app checks for new versions and asks before downloading or installing one, showing what changed. The full changelog is in Settings and on the [releases page](https://github.com/larp-sahur/varios-caras-tools/releases).

## Development

```
cd app
npm install
npm start
npm test
npm run dist
```

To release, raise `version` in `app/package.json`, add the changes at the top of `app/src/data/changelog.json` (English and Portuguese) and push to `main`. The number users see is one major version lower (`2.0.0` is shown as 1.0, `2.1.0` as 1.1), because the updater only accepts numbers that grow. GitHub Actions tests, builds and publishes the installer. More details in [LEIAME.md](app/LEIAME.md) (Portuguese) and credits in [LICENCAS.md](app/LICENCAS.md).

Personal project, not affiliated with Grinding Gear Games, PoE Overlay or Craft of Exile. The Path of Exile 2 logo belongs to Grinding Gear Games.

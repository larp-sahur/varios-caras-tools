# Vários Caras Tools

Overlay for Path of Exile 2 on Windows: price checks, item search with the trade site's filters, market history, Profit Finder, crafting emulator and simulator, stash value from a screenshot, and Atlas loot. English, with Portuguese as an option.

## Download

**[Download the Windows installer](https://github.com/larp-sahur/varios-caras-tools/releases/latest)**: open the page and get `Varios-Caras-Tools-Setup-x.y.z.exe`.

Baixe o instalador para Windows no link acima. The app isn't code-signed, so Windows SmartScreen may warn on the first install. After that, the app finds and downloads new versions by itself, and you choose when to restart.

## Development

```
cd app
npm install
npm start
npm test
npm run dist
```

To release, raise `version` in `app/package.json` and push to `main`. GitHub Actions tests, builds and publishes the installer. More details in [LEIAME.md](app/LEIAME.md) (Portuguese) and credits in [LICENCAS.md](app/LICENCAS.md).

Personal project, not affiliated with Grinding Gear Games, PoE Overlay or Craft of Exile.

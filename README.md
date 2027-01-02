# Flags & Foundries

[![Play now in your browser](https://img.shields.io/badge/%E2%96%B6_PLAY_NOW-15282D?style=for-the-badge&labelColor=F54B25)](https://fatihilecs.github.io/Flags-and-Foundries/)

Play on desktop or turn your phone sideways. No installation required. Saves stay in this browser.

A game by [Fatihilecs Games](https://github.com/Fatihilecs)

**Community edition · 0.1.6 · Real-time strategy for the browser**

[Play locally](#play-locally) · [Release notes](CHANGELOG.md) · [Developer guide](docs/DEVELOPMENT.md) · [Roadmap](ROADMAP.md) · [Contribution guide](CONTRIBUTING.md) · [License](LICENSE.md)

![The community title screen with the animated factory and a freight train](docs/images/menu.png)

Choose a nation on the Europe or World map. Decide how much of your army to commit at the border, when to invest in cities and industry, and whether a naval landing is worth the risk. Zoom from a globe down to a single front and use the command wheel to issue orders.

**[Watch the trailer at F Games Showcase · 08:28](https://youtu.be/_0F_QDCosd8?t=508)** · [Fatihilecs on YouTube](https://www.youtube.com/@Fatihilecs)

> **CPAL-1.0.** You may modify and distribute covered code, including commercially, under the [license](LICENSE.md). Show **Fatihilecs** prominently at the start of each graphical session, including in larger works. Our main menu also links to YouTube as a courtesy. Provide the corresponding covered source for distributions and external deployments, including network use. See sections 3, 14 and 15 and Exhibit B. [Third-party licenses](THIRD_PARTY_LICENSES.md) remain in effect.

## Play locally

Use Node.js 22 with npm and a WebGL 2 browser. Run these commands in the folder containing package.json.

```sh
npm ci
npm test
npm run build-prod
npm run preview
```

Open [the local client](http://127.0.0.1:8080/). The server listens on loopback. For live development run `npm run dev` instead of the last two commands. The map codec and protocol are included in this tree. No submodule setup, release credentials or external map server is required.

For a first match, enter a name, choose **Play**, select Europe or World, choose a country and start. Open settings to change the interface language. English, Turkish, German and Spanish are included.

## Save and resume

During a match, choose **Settings → Save game**. The folder beside Settings on the main menu opens your manual save and the separate two-minute autosave. Settings lets you disable autosave or hide the country stats panel. Use the same browser profile and local address to resume. Clearing site data removes both saves.

## Measure performance

Open **Settings → Performance test** from the main menu. The one-minute test runs a disposable World match with 500 countries. It includes fleet combat, missile strikes, a close city view and camera movement. Loading and warm-up happen before the timer starts. You can cancel at any time.

The report stays in the current session. Copy the results to compare runs on the same device. The suggested FPS cap never changes your settings. See the [measurement guide](docs/PERFORMANCE.md) for metric definitions and repeatable checks.

## Two maps, two views

| Europe · 1024 × 768 | World · 1280 × 720 |
| --- | --- |
| ![Europe map centered on Türkiye](docs/images/Europe.png) | ![World map focused on the eastern Mediterranean](docs/images/World.png) |

These screenshots come from the community build. Country ownership, routes, strategy systems, WebGL rendering and controls are available for testing. Terrain uses a simplified palette with synthetic elevations. Audio uses test signals. The official score, release sound effects, high-resolution atlas, studio logos and distribution credentials are excluded.

## Work on the game

- For a map or camera bug, include the viewport dimensions, zoom level, map, country and steps to reproduce it.
- For a balance change, explain how a player’s decision changes and add a repeatable simulation test.
- For a translation fix, include the language, screen and affected text.

Read the [development notebook](docs/DEVELOPMENT.md), [security policy](SECURITY.md) and [individual contributor agreement](CLA.md). The current [roadmap](ROADMAP.md) lists areas under consideration.

## Origins and permissions

Built on [WarFront.io](https://github.com/WarFrontIO/client) by the WarFront.io Team. Its MIT terms remain in effect for the upstream code. The [Common Public Attribution License 1.0](LICENSE.md) sets separate terms for eligible original work. See the [third-party notices](THIRD_PARTY_LICENSES.md) and [source inventory](docs/PROVENANCE.md) before reusing any part of this project.

This source tree includes [the license and attribution terms](LICENSE.md) and [source notices](NOTICE.txt). The license change applies to this revision. Earlier releases retain the terms accompanying those releases. The previous commercial restrictions do not apply to covered code received under CPAL-1.0.

# Development notebook

## License notices

When editing notices, run `node scripts/sync-notices.mjs` and include the updated in-game text with your changes. Preserve the original third-party grants. The [line comparison](MIXED_FILES.md) describes the initial review snapshot. Review subsequent changes against their own base commits.

## Source layout

| Path | Responsibility |
|---|---|
| src/game | Simulation, match setup, bot behavior, diplomacy, construction and combat |
| src/map | Grids, area calculation, routing and the vendored map codec |
| src/renderer | WebGL 2 scene, terrain paging, camera, text and shaders |
| src/ui | Menu, controls, orders and overlays |
| src/i18n | Device region selection, preferences and UI messages |
| src/audio | Playback, mixer, event timing and music state machine |
| resources | Gameplay grids, preview terrain, style sheets, fonts, flags and test audio |

## Rebuilding fixtures

The checked-in files are sufficient for normal play. For changes to grid geometry, install Python 3 with NumPy and opencv-python-headless in an isolated environment, and install the locked npm dependencies. From the project root run the following.

```sh
python3 scripts/grid.py
npx --no-install tsx scripts/prepare-routes.ts
npm run prepare:sea
python3 scripts/preview-atlas.py
```

The Europe grid retains the shipped final water tile. The community atlas uses 192-pixel interiors with four texels of padding on every side. Keep the texture page constants in TerrainGrid.ts and AtlasShader.frag synchronized. For layout or coastline changes, align country ownership and places separately. These scripts do not regenerate national boundaries.

To regenerate audio fixtures use Python 3 and FFmpeg with MP3 encoding.

```sh
python3 scripts/preview-audio.py
```

Audio previews are short noise beds and synthesized interface signals. They exercise playback and seeking without the release soundtrack. Encoder versions can change binary hashes. Review each changed asset and update only its corresponding SHA-256 entry in docs/preview-hashes.json. A digest is an inventory check, not a license grant.

## Performance checks

The [measurement guide](PERFORMANCE.md) describes the in-game test, headless workloads and regression checks. After changing the grid, water connectivity or area size, regenerate the sea cache above and verify both graphs with `npm run prepare:sea -- --check`. The check compares the full uncompressed graph against a live rebuild and leaves the fixtures untouched.

## Browser smoke test

Start npm run preview. Use a disposable Chromium profile with remote debugging on loopback port 9333 and WebGL 2 enabled. Run `node scripts/smoke.mjs` from a second terminal. Set PORT or CDP_PORT to match your own local test ports. The check opens an isolated browser context and stores screenshots under build/. It checks the menu, preference persistence, audio seek, two map sizes, settings and match exit. The longer touch interaction suite is available through `npm run test:ui`.

The community build supports local single-player matches. The upstream protocol definitions are included for compilation. Live matchmaking and release packaging are outside this edition.

## Browser release

[Play on GitHub Pages](https://fatihilecs.github.io/Flags-and-Foundries/). Publish a stable GitHub release using a version tag such as `v0.1.5`. The Pages workflow builds the tagged commit and runs the tests before deployment. Pushing a tag alone or publishing a prerelease does not update the game. To deploy the current main branch manually, run **Publish browser game** from Actions on main.

Keep static URLs relative to the page directory. To test the project path locally, serve the build from a directory named Flags-and-Foundries under a local HTTP server and open the URL with its trailing slash. Check both maps, audio, a page reload and the terrain worker.

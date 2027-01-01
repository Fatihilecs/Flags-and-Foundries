# Contributing

The current snapshot is for review. The submission process opens after the maintainer approves the [project terms](LICENSE.md) and [contributor agreement](CLA.md). While approval is pending, do not submit code or share builds.

## A small first change

1. Reproduce the issue in a clean local profile. Record the map, selected nation, game mode, language and viewport size.
2. Once submissions open, fork the repository, branch from the current default branch and change one behavior. Use English for code identifiers. Avoid unrelated formatting.
3. For simulation changes, use the existing game clock and seeded randomness. Add a regression test under test/ and register it in test/run.ts when needed. Keep gameplay independent of frame rate.
4. Run the README checks. Verify Europe and World after changes to navigation, routes or input. Test touch and mouse interactions, including 844 × 390 and 1280 × 720 viewports. Include before and after screenshots for visual changes.
5. Open a pull request with the issue link, evidence, licensing information and any performance tradeoffs. Use the finalized contribution process when available.

Never include a personal account, credential, original soundtrack, release logo, private cache, installer or production build. Report security concerns through [SECURITY.md](SECURITY.md). Keep discussions specific and respectful.

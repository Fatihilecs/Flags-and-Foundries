# Contributing

Bug reports, feature suggestions, translations, documentation and patches are welcome. Read the [CPAL-1.0 license](LICENSE.md) before using the code. To report a security issue, follow [SECURITY.md](SECURITY.md) privately.

## A small first change

1. Reproduce the issue in a clean local profile. Record the map, selected nation, game mode, language and viewport size.
2. Fork the repository, branch from the current default branch and change one behavior. Use English for code identifiers. Avoid unrelated formatting.
3. For simulation changes, use the existing game clock and seeded randomness. Add a regression test under test/ and register it in test/run.ts when needed. Keep gameplay independent of frame rate.
4. Run the README checks. Verify Europe and World after changes to navigation, routes or input. Test touch and mouse interactions, including 844 × 390 and 1280 × 720 viewports. Include before and after screenshots for visual changes.
5. Open a pull request with the issue link, evidence, licensing information and any performance tradeoffs. Each author should then follow the acceptance steps below.

Never include private account details, credentials, original soundtrack, release logo, private cache, installer or production build. Report security concerns through [SECURITY.md](SECURITY.md). Keep discussions specific and respectful.

## Contributor agreement for pull requests

This procedure applies to submissions to the official repository only. Using the code under CPAL requires no contributor agreement.

Read [version 1.1 of the individual contributor agreement](CLA.md). You keep ownership. You give the creator permission to use and sublicense your work in commercial and closed-source editions too. If you disagree, you can still discuss ideas and report issues without submitting a patch.

Each author must post the following as a separate comment on the pull request. Replace the two bracketed fields. Use the latest full commit ID shown in the pull request's Commits tab. If the branch changes, each author must confirm the new head before merge.

> I agree to the Flags & Foundries Individual Contributor Agreement 1.1 at https://github.com/Fatihilecs/Flags-and-Foundries/blob/10269f820a201c821df64e7c1537e3eaa9880b70/CLA.md with the individual creator identified there as @Fatihilecs, for my contributions to [pull request URL] through [full head commit ID]. I have authority to submit them and have disclosed all third-party material.

## Maintainer review

Before merging, verify the authors, their authority, third-party notices and test results. Record links to each acceptance comment together with the agreement revision and the reviewed head in the pull request. If authorship, authorization or scope is unclear, leave the request unmerged until resolved. Do not collect personal identity documents in public.

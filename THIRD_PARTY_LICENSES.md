# Provenance and third-party notices

CPAL-1.0 applies to the original Flags & Foundries software and additions. In mixed files, pre-existing MIT portions remain MIT. See [the license](LICENSE.md) and [source notices](NOTICE.txt). Preserve the following notices when using these components. MIT permissions include commercial use of MIT material.

| Material | Provenance | Terms |
|---|---|---|
| Browser client, bundled grid inputs, existing tools and UI elements | [WarFront.io Team](https://github.com/WarFrontIO/client/tree/58eb46ba9a654060e9ae9e21eb26163ced6735ff), modified | [MIT](THIRD_PARTY_MIT.txt) |
| Vendored map codec, including local changes | [MapCodec](https://github.com/WarFrontIO/MapCodec/tree/7f34a89deaf2180181e0d2687e9787c150f5c78a) | [MIT](src/map/codec/LICENSE) |
| Vendored network definitions, including local changes | [protocol](https://github.com/WarFrontIO/protocol/tree/694bd8ce8ccf02fb4e9873c37f816c0ff75d49d4) | [MIT](src/network/protocol/LICENSE) |
| Flag SVGs | [flag-icons 7.3.2](https://github.com/lipis/flag-icons/tree/v7.3.2), Panayiotis Lipiridis | [MIT](resources/atlas/flags/LICENSE) |
| Country grids and city lists | Adapted from [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 1:10m Admin 0 and populated places | Public domain source data |
| Barlow and Barlow Condensed | Barlow Project Authors | [SIL OFL 1.1](resources/atlas/foundry/OFL.txt) |
| Overpass, Overpass Mono and upstream font atlas | [Overpass](https://github.com/RedHatOfficial/Overpass) | [OFL](resources/fonts/OFL.txt) and [Mono notice](resources/fonts/OFL-mono.txt) |

The preview atlas uses the upstream map palette as game data. Its relief and material layers are synthetic. No official score, studio logos, release audio banks, satellite imagery or original high-resolution terrain tiles are included. Geographic boundaries are approximate gameplay data. Existing names and third-party marks belong to their respective holders.

[File inventory](docs/PROVENANCE.md) distinguishes unchanged and modified upstream files. A new path alone does not establish ownership. The [line comparison](docs/MIXED_FILES.md) identifies edits against pinned revisions for review. The two vendored modules keep their MIT notices, including for this snapshot's local edits. Build tools installed through npm retain their respective licenses. See package-lock.json for exact dependencies and the installed packages for their individual notices.

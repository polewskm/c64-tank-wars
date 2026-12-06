# Microsoft BASIC for the 6502

Microsoft BASIC for 6502 Microprocessor, Version 1.1: the source the BASIC ROM in `roms/basic/` is ported from.
Its repository is <https://github.com/microsoft/BASIC-M6502>, at commit `7460af2c03ae19c0e60ff327489229d2005b9357`.
The licence is MIT, Copyright (c) Microsoft Corporation, in `LICENSE`.

`node tools/vendor.mjs fetch vendor/ms-basic` downloads each file and refuses it unless its SHA-256 is the one
`DOWNLOADS` in `tools/vendor.mjs` pins, and `node tools/vendor.mjs check` compares them offline.

| File | Url | SHA-256 |
| --- | --- | --- |
| `m6502.asm` | <https://raw.githubusercontent.com/microsoft/BASIC-M6502/7460af2c03ae19c0e60ff327489229d2005b9357/m6502.asm> | `8f9e48dcae34eefce0462f1e7c4379dfe2c8aa98c0b772041d9989b40bcbff3b` |
| `LICENSE` | <https://raw.githubusercontent.com/microsoft/BASIC-M6502/7460af2c03ae19c0e60ff327489229d2005b9357/LICENSE> | `561ee3b30fa5ad0b65e542e85212960769eb9b26d68dca285b739486fa2ce10a` |

The files are byte for byte as the commit has them and are never edited.

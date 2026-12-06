# Imagery

The photos the web version's page shows. `node tools/vendor.mjs fetch` downloads each from Wikimedia Commons and
refuses it unless its SHA-256 is the one `DOWNLOADS` in `tools/vendor.mjs` pins, and `node tools/vendor.mjs check`
compares them offline
([ADR-1012](../../docs/decisions/1012-the-web-versions-page-is-typescript-react-and-mui-themed-with-ncode-brand.md)).
Each file is Commons' 960-pixel-wide rendering of the original photo, which stays under the original's licence.

| File | What it shows | Source page | Author | Licence, read on 2026-12-06 | Bytes | SHA-256 |
| --- | --- | --- | --- | --- | --- | --- |
| `commodore-64.jpg` | A Commodore 64 home computer | <https://commons.wikimedia.org/wiki/File:Commodore-64-Computer-FL.jpg> | Evan-Amos | Public domain: "I, the copyright holder of this work, release this work into the public domain. This applies worldwide." | 70295 | `38daa96cdbc2493d199c9f466f2788cd248d63ffe0db66793e49337d36008f1b` |
| `commodore-1541.jpg` | A Commodore 1541 floppy disk drive | <https://commons.wikimedia.org/wiki/File:Commodore-64-1541-Floppy-Drive-01.jpg> | Evan-Amos | Public domain, as above | 58313 | `fe359eb5094163549a9b8815390e2ca6444f6aea73275b19c7cb6aef322907c2` |

Downloaded from:

- `commodore-64.jpg`:
  <https://upload.wikimedia.org/wikipedia/commons/thumb/e/e9/Commodore-64-Computer-FL.jpg/960px-Commodore-64-Computer-FL.jpg>
- `commodore-1541.jpg`:
  <https://upload.wikimedia.org/wikipedia/commons/thumb/d/dd/Commodore-64-1541-Floppy-Drive-01.jpg/960px-Commodore-64-1541-Floppy-Drive-01.jpg>

The public-domain dedication covers the photos, not the products in them: Commodore 64, the 1541 and the Commodore
logo on their cases are trademarks of their owner, and C64 Tank Wars is not affiliated with or endorsed by it. The
page names the Commodore 64 only to say what the game runs on, and shows no Commodore logo as its own.

When Commons renders a file again with other bytes, `fetch` refuses it: check the new file, then pin its SHA-256.

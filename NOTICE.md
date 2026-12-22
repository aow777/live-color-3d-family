STLWKR is the shop application for William Steele's home print business in Willacoochee.

The painter, quote, checkout, shop desk, and webhook were written for this project.
They are not a copy of CthulHue (https://github.com/LabcraftStudio/CthulHue).

Two pieces of third-party data are included on purpose:

- `lib/data/filament-mixer.json` — FilamentMixer degree-4 polynomial, Copyright Justin Hayes, MIT License. It predicts mix colors. It does not include Mixbox.
- `lib/data/bambu-measured-mixes.json` — Bambu Studio's measured mix colors (`standard_color_recipes.json`), Copyright Bambu Lab, GNU Affero General Public License v3.0. The license text is in `LICENSES/AGPL-3.0.txt`.

Because the measured-mix table is part of this networked shop, the source of the shop has to stay public under the AGPL for anyone who uses the site. The MIT pieces keep their MIT notices.

`paint_color` values follow the public TriangleSelector encoding used by Bambu Studio and PrusaSlicer. That codec was reimplemented here. Slot 1 is `4`, slot 2 is `8`, and later slots use the escape nibble.

Bambu PLA names and the stocked hex colors are product colors. This family copy stocks Bambu PLA Palette CMYKW. Bambu Lab, Bambu Studio, H3C, and Full Spectrum are trademarks of their owners. STLWKR is not affiliated with them.

This repository is a friends-and-family test copy of https://github.com/aow777/live-color-3d. The original `main` branch is not modified by this copy.

Other libraries, from npm: three.js (MIT), three-mesh-bvh (MIT), JSZip (MIT or GPLv3), Next.js and React (their own licenses).

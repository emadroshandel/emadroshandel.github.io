# Third-party notices

The page bundles these libraries and fonts so that it loads nothing from other servers.

| Component | Version | Licence | Files |
|---|---|---|---|
| [three.js](https://threejs.org/) | 0.180.0 | MIT | `assets/vendor/three.module.min.js`, `assets/vendor/three.core.min.js` |
| [d3-selection](https://github.com/d3/d3-selection) | 3.0.1 | ISC | `assets/vendor/d3-subset.min.js` |
| [d3-scale](https://github.com/d3/d3-scale) (with d3-interpolate, d3-color, d3-format, d3-time, d3-time-format) | 4.0.3 | ISC | `assets/vendor/d3-subset.min.js` |
| [d3-axis](https://github.com/d3/d3-axis) | 3.0.1 | ISC | `assets/vendor/d3-subset.min.js` |
| [d3-array](https://github.com/d3/d3-array) | 3.2.5 | ISC | `assets/vendor/d3-subset.min.js` |
| [d3-transition](https://github.com/d3/d3-transition) (with d3-timer, d3-ease, d3-dispatch) | 3.0.2 | ISC | `assets/vendor/d3-subset.min.js` |
| [Inter](https://rsms.me/inter/) variable font, Latin subset | via @fontsource-variable/inter | SIL Open Font License 1.1 | `assets/fonts/inter-latin-wght-normal.woff2` |
| [JetBrains Mono](https://www.jetbrains.com/lp/mono/) variable font, Latin subset | via @fontsource-variable/jetbrains-mono | SIL Open Font License 1.1 | `assets/fonts/jetbrains-mono-latin-wght-normal.woff2` |

## Rebuilding the D3 subset

`assets/vendor/d3-subset.min.js` is a single ES module that exports only what `assets/js/chart.js` imports. To rebuild it:

```bash
npm i d3-selection@3 d3-scale@4 d3-axis@3 d3-array@3 d3-transition@3 esbuild
cat > d3-entry.js <<'EOF'
export { select } from "d3-selection";
export { scaleBand, scaleLinear } from "d3-scale";
export { axisBottom, axisLeft } from "d3-axis";
export { max } from "d3-array";
import "d3-transition";
EOF
npx esbuild d3-entry.js --bundle --format=esm --minify --outfile=assets/vendor/d3-subset.min.js
```

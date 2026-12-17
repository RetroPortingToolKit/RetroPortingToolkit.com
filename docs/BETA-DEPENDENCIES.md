# Beta dependency review, 17 December 2026

The npm registry was unreachable during local verification. This offline comparison matches exact versions in the root package-lock.json at 3da383d against npm's cached advisory records dated 28 November through 17 December. Each row is a distinct GitHub advisory. Parent dependency warnings are counted only at their underlying package. A fresh audit may find additional issues or revised ranges.

The static site uses Astro at build time. The beta Worker handles requests directly. This inventory includes developer tooling, scripts and transitive packages, so a version match alone does not establish exposure in the deployed Worker. Treat untrusted build inputs with particular care given Astro's AVIF advisory.

## Compatible version candidates

Cached registry metadata lists Wrangler 4.175.0, Nodemailer 10.6.7, Discord.js 14.28.1 and Remotion CLI 4.0.550 within the current manifest ranges. Nodemailer 10.6.7 falls outside all three listed Nodemailer ranges. Compatibility and transitive fixes still need a fresh install and tests. Astro 6.4.8 and Vite 7.3.8 were already the highest cached versions allowed by the manifest and override. No dependency or lockfile changes were made.

## 39 cached advisory matches

| Package | Locked versions | Severity | Advisory | Affected range |
| --- | --- | --- | --- | --- |
| astro | 6.4.8 | critical | [GHSA-26w7-cxv4-gfx2](https://github.com/advisories/GHSA-26w7-cxv4-gfx2) | <7.2.8 |
| astro | 6.4.8 | low | [GHSA-7pw4-f3q4-r2p2](https://github.com/advisories/GHSA-7pw4-f3q4-r2p2) | >=3.10.0 <7.0.4 |
| astro | 6.4.8 | low | [GHSA-mh32-jxcr-mh9f](https://github.com/advisories/GHSA-mh32-jxcr-mh9f) | <=7.4.4 |
| astro | 6.4.8 | moderate | [GHSA-376h-93r7-7g6f](https://github.com/advisories/GHSA-376h-93r7-7g6f) | <=7.2.3 |
| astro | 6.4.8 | moderate | [GHSA-4g3v-8h47-v7g6](https://github.com/advisories/GHSA-4g3v-8h47-v7g6) | >=2.9.0 <=7.0.9 |
| astro | 6.4.8 | moderate | [GHSA-98hj-9722-w3j8](https://github.com/advisories/GHSA-98hj-9722-w3j8) | <7.3.2 |
| astro | 6.4.8 | moderate | [GHSA-f48w-9m4c-m7f5](https://github.com/advisories/GHSA-f48w-9m4c-m7f5) | <7.0.6 |
| astro | 6.4.8 | moderate | [GHSA-r3h5-4585-7x3w](https://github.com/advisories/GHSA-r3h5-4585-7x3w) | >=5.14.3 <=7.4.6 |
| cross-spawn | 7.0.6 | critical | [GHSA-ghv9-86vm-4v8m](https://github.com/advisories/GHSA-ghv9-86vm-4v8m) | >=7.0.0 <7.1.0 |
| cross-spawn | 7.0.6 | high | [GHSA-m6qr-m48x-3xhh](https://github.com/advisories/GHSA-m6qr-m48x-3xhh) | >=7.0.4 <7.1.0 |
| cross-spawn | 7.0.6 | high | [GHSA-w3gc-668g-rf8f](https://github.com/advisories/GHSA-w3gc-668g-rf8f) | >=7.0.0 <7.1.1 |
| css-what | 7.0.0 | moderate | [GHSA-2xp8-p559-r942](https://github.com/advisories/GHSA-2xp8-p559-r942) | >=2.0.0 <8.1.0 |
| css-what | 7.0.0 | moderate | [GHSA-4x64-245j-54h4](https://github.com/advisories/GHSA-4x64-245j-54h4) | >=3.0.0 <8.1.0 |
| css-what | 7.0.0 | moderate | [GHSA-9j36-46c5-8qff](https://github.com/advisories/GHSA-9j36-46c5-8qff) | >=3.0.0 <8.1.0 |
| esbuild | 0.27.7 | low | [GHSA-g7r4-m6w7-qqqr](https://github.com/advisories/GHSA-g7r4-m6w7-qqqr) | >=0.27.3 <0.28.1 |
| fast-uri | 3.1.8 | low | [GHSA-333x-w4r6-6crp](https://github.com/advisories/GHSA-333x-w4r6-6crp) | >=3.0.0 <3.1.9 |
| fast-uri | 3.1.8 | low | [GHSA-xhq7-xmqj-769h](https://github.com/advisories/GHSA-xhq7-xmqj-769h) | >=3.0.0 <3.1.9 |
| fast-uri | 3.1.8 | moderate | [GHSA-w74x-v6f9-j3xg](https://github.com/advisories/GHSA-w74x-v6f9-j3xg) | >=3.0.0 <3.1.9 |
| fast-uri | 3.1.8 | moderate | [GHSA-wjr9-j795-jxcr](https://github.com/advisories/GHSA-wjr9-j795-jxcr) | >=3.1.3 <3.1.9 |
| nodemailer | 10.0.13 | moderate | [GHSA-85x2-q946-cp5h](https://github.com/advisories/GHSA-85x2-q946-cp5h) | >=3.0.0 <10.1.4 |
| nodemailer | 10.0.13 | moderate | [GHSA-8c8m-p3m8-cjg8](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8) | >=3.0.0 <10.1.4 |
| nodemailer | 10.0.13 | moderate | [GHSA-m943-m63m-w62w](https://github.com/advisories/GHSA-m943-m63m-w62w) | >=3.0.0 <10.1.4 |
| postcss-selector-parser | 7.1.5 | moderate | [GHSA-rj75-hqrm-r3gf](https://github.com/advisories/GHSA-rj75-hqrm-r3gf) | >=7.0.0 <7.1.6 |
| semver | 7.5.3, 7.8.5 | moderate | [GHSA-rfgr-cjwv-66j6](https://github.com/advisories/GHSA-rfgr-cjwv-66j6) | >=7.0.0 <7.8.6 |
| sharp | 0.34.5, 0.35.4 | high | [GHSA-wq5f-xc86-pv6w](https://github.com/advisories/GHSA-wq5f-xc86-pv6w) | <0.35.5 |
| sharp | 0.34.5 | high | [GHSA-f88m-g3jw-g9cj](https://github.com/advisories/GHSA-f88m-g3jw-g9cj) | <0.35.0 |
| sharp | 0.34.5 | high | [GHSA-rgj7-g3m4-5g8c](https://github.com/advisories/GHSA-rgj7-g3m4-5g8c) | <0.35.4 |
| source-map-js | 1.2.1 | high | [GHSA-68fv-2mgg-jv7q](https://github.com/advisories/GHSA-68fv-2mgg-jv7q) | >=1.0.0 <1.2.2 |
| terser | 5.51.2 | moderate | [GHSA-6jpm-p5cq-9q44](https://github.com/advisories/GHSA-6jpm-p5cq-9q44) | >=5.0.0 <5.51.3 |
| undici | 6.29.0 | high | [GHSA-2m5v-pch6-74hx](https://github.com/advisories/GHSA-2m5v-pch6-74hx) | >=4.0.0 <6.29.1 |
| undici | 6.29.0 | high | [GHSA-qrxm-fqhp-jwvm](https://github.com/advisories/GHSA-qrxm-fqhp-jwvm) | >=4.2.1 <6.29.1 |
| undici | 6.29.0 | high | [GHSA-xjj6-f33q-929c](https://github.com/advisories/GHSA-xjj6-f33q-929c) | >=6.23.0 <6.29.1 |
| undici | 6.29.0 | moderate | [GHSA-4qv8-2p9j-2685](https://github.com/advisories/GHSA-4qv8-2p9j-2685) | >=6.5.0 <6.29.1 |
| undici | 6.29.0 | moderate | [GHSA-9fm3-97px-rjf6](https://github.com/advisories/GHSA-9fm3-97px-rjf6) | >=5.15.0 <6.29.1 |
| undici | 7.29.1 | high | [GHSA-4w7w-5xrc-9h26](https://github.com/advisories/GHSA-4w7w-5xrc-9h26) | >=7.0.0 <7.30.1 |
| undici | 7.29.1 | moderate | [GHSA-55wc-3pg8-jfw6](https://github.com/advisories/GHSA-55wc-3pg8-jfw6) | >=7.15.0 <7.30.1 |
| undici | 7.29.1 | moderate | [GHSA-f72v-6w45-q472](https://github.com/advisories/GHSA-f72v-6w45-q472) | >=7.15.0 <7.30.1 |
| ws | 8.21.0, 8.21.3 | high | [GHSA-37g9-w4hg-h9qr](https://github.com/advisories/GHSA-37g9-w4hg-h9qr) | >=8.0.0 <8.23.0 |
| zod | 4.4.3 | high | [GHSA-mrhx-c7xc-m3w5](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5) | <4.6.6 |

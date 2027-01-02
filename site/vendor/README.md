# Vendored highlight.js

`highlight.min.js` — [highlight.js](https://highlightjs.org/) 11.13.0 with the
full language set (194 registered languages) and auto-detection. It is served
locally as a classic script; the site makes no CDN or other network request
for it. The bundle exposes `window.hljs` in the browser and
`module.exports` in Node.

License: BSD-3-Clause, see `highlight.js.LICENSE.txt` and the root `NOTICE`.
The banner at the top of the bundle is kept from the package metadata.

Build provenance (reproducible from the npm tarballs):

```text
highlight.js@11.13.0 (https://registry.npmjs.org/highlight.js/-/highlight.js-11.13.0.tgz)
esbuild@0.28.2 (win32-x64 binary from npm)

entry.js: module.exports = require("highlight.js/lib/index.js")
esbuild entry.js --bundle --minify --platform=browser --format=iife \
  --global-name=hljs --target=es2018 --legal-comments=none --outfile=highlight.bundle.js

then prepend:
  /*! highlight.js v11.13.0 | BSD-3-Clause | Copyright (c) 2006, Ivan Sagalaev | https://highlightjs.org/ | locally bundled; see highlight.js.LICENSE.txt */
and append:
  if (typeof module === "object" && module.exports) { module.exports = hljs; }
```

The appended CommonJS export is what lets `comments/markdown-blocks.js` use the
same file in Node tests. `ignoreIllegals: true` is used by the caller, and a
failed highlight falls back to escaped plain text.

// Qwen Code installs an extension as files only (no npm install), so dist/ carries everything:
// @qwen-code/channel-base and its dependencies are bundled in. The MLS core stays in ../mls.
import { build } from "esbuild";
const common = { bundle: true, platform: "node", format: "esm", target: "node20", legalComments: "eof", logLevel: "info",
  banner: { js: "import { createRequire as __bcbCreateRequire } from 'node:module'; const require = __bcbCreateRequire(import.meta.url);" } };
await build({ ...common, entryPoints: ["src/index.ts"], outfile: "dist/index.js" });
await build({ ...common, entryPoints: ["src/cli.ts"], outfile: "dist/cli.js" });
await build({ ...common, entryPoints: ["src/mcp.ts"], outfile: "dist/mcp.js" });

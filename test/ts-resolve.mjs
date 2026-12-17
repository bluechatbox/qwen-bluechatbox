// Lets plain Node run the plugin's TypeScript for the offline tests: "./client.js" resolves to "./client.ts".
// Used by: node --experimental-transform-types --import ./test/ts-resolve.mjs test/e2e-sim.mjs
import { register } from "node:module";
register("data:text/javascript," + encodeURIComponent(`
  export async function resolve(spec, ctx, next) {
    if ((spec.startsWith("./") || spec.startsWith("../")) && spec.endsWith(".js") && !spec.includes("/mls/")) {
      try { return await next(spec.slice(0, -3) + ".ts", ctx); } catch {}
    }
    return next(spec, ctx);
  }`), import.meta.url);

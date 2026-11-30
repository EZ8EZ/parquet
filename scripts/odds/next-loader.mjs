// Lets a plain `node` script import app modules that use `next/cache`, `next/headers` and
// `@/` paths (Next resolves those itself). Usage: node --import ./scripts/odds/next-loader.mjs <script>
import { register } from "node:module";
register("./next-hooks.mjs", import.meta.url);

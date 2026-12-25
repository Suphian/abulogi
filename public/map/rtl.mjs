// rtl.js and the WASM binary are from @mapbox/mapbox-gl-rtl-text 1.0.0 (LICENSE.md).
import { createRTL } from "./rtl.js";

const wasm = new URL("./mapbox-gl-rtl-text.wasm", import.meta.url);
self.registerRTLTextPlugin(await createRTL(fetch(wasm)));

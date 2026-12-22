import stockfishPackage from "stockfish/package.json"

import { engineFileName } from "@/lib/engine/engine-files.mjs"

export const ENGINE_URL = `/stockfish/${engineFileName(stockfishPackage.version, "js")}`
// The worker derives this address from its own.
export const ENGINE_WASM_URL = `/stockfish/${engineFileName(stockfishPackage.version, "wasm")}`

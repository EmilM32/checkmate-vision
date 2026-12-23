import stockfishPackage from "stockfish/package.json"

import {
  engineFileName,
  engineLicenseFileName,
} from "@/lib/engine/engine-files.mjs"

export const ENGINE_URL = `/stockfish/${engineFileName(stockfishPackage.version, "js")}`
// The worker derives this address from its own.
export const ENGINE_WASM_URL = `/stockfish/${engineFileName(stockfishPackage.version, "wasm")}`

export const ENGINE_VERSION = stockfishPackage.version
export const ENGINE_LICENSE_URL = `/stockfish/${engineLicenseFileName(ENGINE_VERSION)}`
// The GPL asks for the source of the exact version that is served.
export const ENGINE_SOURCE_URL = `https://github.com/nmrugg/stockfish.js/tree/v${ENGINE_VERSION}`

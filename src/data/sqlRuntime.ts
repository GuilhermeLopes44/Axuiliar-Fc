import type { SqlJsStatic } from 'sql.js'

// O motor de SQLite (WebAssembly) pesa perto de 1 MB, então só é baixado quando alguém importa ou exporta .sqlite.
let loading: Promise<SqlJsStatic> | undefined

export function loadSql(): Promise<SqlJsStatic> {
  loading ??= (async () => {
    const [{ default: init }, { default: wasmUrl }] = await Promise.all([import('sql.js'), import('sql.js/dist/sql-wasm.wasm?url')])
    return init({ locateFile: () => wasmUrl })
  })().catch((e) => { loading = undefined; throw new Error(`Não foi possível iniciar o SQLite neste navegador (${e instanceof Error ? e.message : 'erro desconhecido'}).`) })
  return loading
}

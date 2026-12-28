// Recursos do lugar onde o app está aberto. Dentro do Claude (artefato) existe `window.claude`,
// que guarda dados na conta e salva arquivos; fora dele o app usa só o navegador.

interface ClaudeApi { use(name: string): Promise<unknown> }

export function claudeApi(): ClaudeApi | undefined {
  const c = (window as unknown as { claude?: ClaudeApi }).claude
  return typeof c?.use === 'function' ? c : undefined
}

interface Downloads { save(req: { filename: string; data: string | Blob }): Promise<unknown> }

/** Entrega um arquivo ao usuário. Devolve false se ele recusou ou se o ambiente não permite. */
export async function saveFile(filename: string, content: string | Uint8Array | Blob, mime = 'application/octet-stream'): Promise<boolean> {
  const blob = content instanceof Blob ? content : new Blob([content as BlobPart], { type: typeof content === 'string' ? 'text/plain;charset=utf-8' : mime })
  const api = claudeApi()
  if (api) {
    try {
      const downloads = (await api.use('downloads')) as Downloads | null
      if (downloads) { await downloads.save({ filename, data: typeof content === 'string' ? content : blob }); return true }
    } catch { return false }
  }
  try {
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return true
  } catch { return false }
}

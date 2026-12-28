// Recursos do lugar onde o app está aberto. Dentro do Claude (artefato) existe `window.claude`,
// que guarda dados na conta e salva arquivos; fora dele o app usa só o navegador.

interface ClaudeApi { use(name: string): Promise<unknown> }

export function claudeApi(): ClaudeApi | undefined {
  const c = (window as unknown as { claude?: ClaudeApi }).claude
  return typeof c?.use === 'function' ? c : undefined
}

interface Downloads { save(req: { filename: string; data: string }): Promise<unknown> }

/** Entrega um arquivo de texto ao usuário. Devolve false se ele recusou ou se o ambiente não permite. */
export async function saveFile(filename: string, text: string): Promise<boolean> {
  const api = claudeApi()
  if (api) {
    try {
      const downloads = (await api.use('downloads')) as Downloads | null
      if (downloads) { await downloads.save({ filename, data: text }); return true }
    } catch { return false }
  }
  try {
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    URL.revokeObjectURL(url)
    return true
  } catch { return false }
}

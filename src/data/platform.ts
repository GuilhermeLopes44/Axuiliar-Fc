// Recursos do lugar onde o app está aberto. Dentro do Claude (artefato) existe `window.claude`,
// que guarda dados na conta e salva arquivos; fora dele o app usa só o navegador.

import { strToU8, zipSync } from 'fflate'

interface ClaudeApi { use(name: string): Promise<unknown> }

export function claudeApi(): ClaudeApi | undefined {
  const c = (window as unknown as { claude?: ClaudeApi }).claude
  return typeof c?.use === 'function' ? c : undefined
}

interface Downloads { save(req: { filename: string; data: string | Blob }): Promise<unknown> }

// O Claude só salva extensões de uma lista fixa. Dos nossos formatos, .sqlite e .sql ficam de fora.
const CLAUDE_EXTENSIONS = new Set(['json', 'csv', 'xlsx', 'zip', 'txt', 'md'])

/** Nome e conteúdo aceitos pelo Claude: o que ele não salva vai dentro de um .zip, com o nome original. */
export function packForClaude<T extends string | Uint8Array | Blob>(filename: string, content: T): { filename: string; data: T | Uint8Array } {
  const ext = filename.toLowerCase().split('.').pop() ?? ''
  if (CLAUDE_EXTENSIONS.has(ext) || content instanceof Blob) return { filename, data: content }
  return { filename: `${filename}.zip`, data: zipSync({ [filename]: typeof content === 'string' ? strToU8(content) : content }) }
}

/** Entrega um arquivo ao usuário. Devolve false se ele recusou ou se o ambiente não permite. */
export async function saveFile(filename: string, content: string | Uint8Array | Blob, mime = 'application/octet-stream'): Promise<boolean> {
  const api = claudeApi()
  if (api) {
    try {
      const downloads = (await api.use('downloads')) as Downloads | null
      if (downloads) {
        const file = packForClaude(filename, content)
        await downloads.save({ filename: file.filename, data: file.data instanceof Uint8Array ? new Blob([file.data as BlobPart]) : file.data })
        return true
      }
    } catch { return false }
  }
  try {
    const url = URL.createObjectURL(content instanceof Blob ? content : new Blob([content as BlobPart], { type: typeof content === 'string' ? 'text/plain;charset=utf-8' : mime }))
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    a.click()
    setTimeout(() => URL.revokeObjectURL(url), 2000)
    return true
  } catch { return false }
}

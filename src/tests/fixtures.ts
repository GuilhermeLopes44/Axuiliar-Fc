import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { emptyDb, type Career, type Database } from '../domain/model'
import { planImport } from '../domain/importPlan'
import { readJson } from '../data/readers'

export const ARCHIVE_PATH = fileURLToPath(new URL('../../public/careers/the-red-archive.json', import.meta.url))
export const archiveText = (): string => readFileSync(ARCHIVE_PATH, 'utf8')

/** O acervo real, carregado pelo mesmo caminho que o app usa (leitor JSON + plano de importação). */
export function archiveDb(): Database {
  const plan = planImport(emptyDb(), readJson(archiveText(), 'the-red-archive.json').tables, 'mesclar')
  if (plan.problems.some((p) => p.level === 'erro') || plan.novosErros.length) throw new Error('O acervo deixou de importar sem erros.')
  return plan.result
}

export const careerOf = (db: Database, origem: Career['origem'] = 'save'): Career => ({ id: 'c1', nome: 'Carreira', jogo: 'EA SPORTS FC 27', origem, criadaEm: '2026-01-01T00:00:00.000Z', atualizadaEm: '2026-01-01T00:00:00.000Z', db, log: [] })

import { useEffect, useState } from 'react'

export type PageId = 'carreiras' | 'painel' | 'elenco' | 'competicoes' | 'partidas' | 'mercado' | 'inteligencia' | 'museu' | 'dados'
export const PAGES: PageId[] = ['carreiras', 'painel', 'elenco', 'competicoes', 'partidas', 'mercado', 'inteligencia', 'museu', 'dados']

export interface Route { page: PageId; arg?: string }

const parse = (): Route => {
  const [page, ...rest] = window.location.hash.replace(/^#\/?/, '').split('/')
  return { page: (PAGES as string[]).includes(page) ? (page as PageId) : 'carreiras', arg: rest.length ? decodeURIComponent(rest.join('/')) : undefined }
}

/** Rotas por hash (#painel, #elenco/<jogador_id>): funcionam em qualquer hospedagem estática e dentro do Claude. */
export function useRoute(): Route {
  const [route, setRoute] = useState(parse)
  useEffect(() => {
    const on = () => { setRoute(parse()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}

export const go = (hash: string) => { window.location.hash = hash }

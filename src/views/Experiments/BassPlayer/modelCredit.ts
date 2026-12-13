import type { OptionCredit } from '@/stores/viewConfig'

/** The parts of a glTF or VRM file that say who made it. */
type CreditSource = {
  asset?: { extras?: { author?: unknown; license?: unknown; source?: unknown } }
  extensions?: {
    VRM?: { meta?: { author?: unknown; licenseName?: unknown; contactInformation?: unknown } }
  }
}

/**
 * A file's text without the web address sites add in brackets after a name.
 * @param value - Whatever the file holds
 * @returns The name, if it is text
 */
const nameOf = (value: unknown): string | undefined =>
  typeof value === 'string' ? value.replace(/\s*\(https?:[^)]*\)/, '').trim() : undefined

/**
 * Only a web address becomes a link: a file may hold anything, a script address included.
 * @param value - Whatever the file holds
 * @returns The address, if it is one
 */
const linkOf = (value: unknown): string | undefined =>
  typeof value === 'string' && /^https?:\/\//.test(value) ? value : undefined

/**
 * Who a downloaded model says made it.
 * @param file - The file's header, as VRM or a model site writes it
 * @returns The credit, or nothing for a file that names no author
 */
export const readCredit = ({ asset, extensions }: CreditSource): OptionCredit | undefined => {
  const meta = extensions?.VRM?.meta
  const extras = asset?.extras
  const author = nameOf(meta?.author) || nameOf(extras?.author)
  if (!author) return undefined
  return {
    author,
    licence: nameOf(meta?.licenseName) || nameOf(extras?.license),
    link: linkOf(meta?.contactInformation) || linkOf(extras?.source)
  }
}

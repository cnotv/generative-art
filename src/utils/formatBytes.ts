const KILOBYTE = 1024
const MEGABYTE = KILOBYTE ** 2
const GIGABYTE = KILOBYTE ** 3

/**
 * Writes a file size in the largest unit that keeps it above one.
 * @param bytes The size in bytes
 * @returns The size with its unit
 */
export const formatBytes = (bytes: number): string => {
  if (bytes < KILOBYTE) return `${bytes} B`
  if (bytes < MEGABYTE) return `${(bytes / KILOBYTE).toFixed(1)} KB`
  if (bytes < GIGABYTE) return `${(bytes / MEGABYTE).toFixed(2)} MB`
  return `${(bytes / GIGABYTE).toFixed(2)} GB`
}

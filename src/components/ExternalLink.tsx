import type { ReactNode } from 'react'
import { safeUrl } from '../lib/format'

export default function ExternalLink({ url, className, children }: { url?: string; className?: string; children: ReactNode }) {
  const href = safeUrl(url)
  return href ? <a className={className} href={href} target="_blank" rel="noopener">{children}</a> : null
}

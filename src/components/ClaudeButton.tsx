import Link from "next/link";
import { claudeInstallLink } from "@/lib/claude-link";

/**
 * Bouton « Connecter Claude en 1 clic », présent partout. Formule Premium payée : il ouvre Claude.
 * Sinon il est grisé, avec un cadenas, et mène au choix de la formule (il ne branche rien).
 */
export function ClaudeButton({ allowed, className = "btn primary", lockedHref = "/app/billing#changer", label = "Connecter Claude en 1 clic", arrow = false }: { allowed: boolean; className?: string; lockedHref?: string; label?: string; arrow?: boolean }) {
  if (allowed) return <a className={className} href={claudeInstallLink()} target="_blank" rel="noopener noreferrer">{label}{arrow && <> <span aria-hidden="true">→</span></>}</a>;
  return <Link className={`${className} claude-off`} href={lockedHref} title="Inclus dans la formule Premium" aria-label={`${label} : inclus dans la formule Premium`}><span aria-hidden="true">🔒</span> {label} <small>Premium</small></Link>;
}

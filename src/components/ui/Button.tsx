import clsx from 'clsx';
import type { ButtonHTMLAttributes } from 'react';

type Variant = 'primary' | 'ghost' | 'subtle' | 'danger';
interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: 'sm' | 'md' | 'icon';
  active?: boolean;
}

const variants: Record<Variant, string> = {
  primary: 'bg-accent text-black font-semibold hover:brightness-110',
  ghost: 'text-ink/80 hover:bg-white/10 hover:text-ink',
  subtle: 'bg-panel2 text-ink hover:bg-white/10 border border-line',
  danger: 'bg-red-500/90 text-white hover:bg-red-500',
};
const sizes = { sm: 'h-7 px-2.5 text-xs gap-1.5', md: 'h-9 px-4 text-sm gap-2', icon: 'h-8 w-8' };

/** Bouton de base (style shadcn/ui, écrit à la main pour rester léger). */
export function Button({ variant = 'ghost', size = 'md', active, className, type = 'button', ...rest }: Props) {
  return (
    <button
      type={type}
      className={clsx(
        'inline-flex shrink-0 items-center justify-center rounded transition active:scale-95 disabled:pointer-events-none disabled:opacity-35',
        'outline-none focus-visible:ring-2 focus-visible:ring-accent/60',
        variants[variant],
        sizes[size],
        active && 'bg-accent/15 !text-accent',
        className,
      )}
      {...rest}
    />
  );
}

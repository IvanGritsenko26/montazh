import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

type Variant = 'default' | 'secondary' | 'outline' | 'ghost' | 'destructive';
type Size = 'default' | 'sm' | 'lg' | 'icon';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
}

const variants: Record<Variant, string> = {
  default: 'bg-primary text-primary-foreground font-semibold hover:brightness-95',
  secondary: 'bg-muted text-foreground hover:bg-muted/70',
  outline: 'border border-border bg-transparent hover:bg-muted/50',
  ghost: 'bg-transparent hover:bg-muted/60',
  destructive: 'bg-destructive text-white hover:brightness-95',
};
const sizes: Record<Size, string> = {
  default: 'h-12 px-4',
  sm: 'h-9 px-3 text-sm',
  lg: 'h-14 px-6 text-lg',
  icon: 'h-12 w-12',
};

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { className, variant = 'default', size = 'default', type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg text-base transition disabled:opacity-50 disabled:pointer-events-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/60',
        variants[variant],
        sizes[size],
        className,
      )}
      {...props}
    />
  );
});

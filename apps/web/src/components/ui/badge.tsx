import type { HTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export function Badge({ className, variant = 'default', ...props }: HTMLAttributes<HTMLSpanElement> & { variant?: 'default' | 'secondary' | 'outline' }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium',
        variant === 'default' && 'bg-primary text-primary-foreground',
        variant === 'secondary' && 'bg-muted text-foreground',
        variant === 'outline' && 'border border-border',
        className,
      )}
      {...props}
    />
  );
}

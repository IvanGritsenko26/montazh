import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/lib/utils';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...props }, ref) {
  return (
    <input
      ref={ref}
      className={cn(
        'h-12 w-full rounded-lg border border-border bg-card px-3 text-base outline-none focus:ring-2 focus:ring-primary/50',
        className,
      )}
      {...props}
    />
  );
});

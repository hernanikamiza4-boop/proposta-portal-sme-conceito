import { forwardRef, type InputHTMLAttributes } from 'react';
import { cn } from '@/components/lib/cn';

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...props },
  ref,
) {
  return (
    <input
      ref={ref}
      className={cn('h-11 w-full rounded-md border border-line bg-white px-3 text-sm text-ink outline-none transition focus:border-forest focus:ring-2 focus:ring-forest/15 placeholder:text-[#89918b]', className)}
      {...props}
    />
  );
});

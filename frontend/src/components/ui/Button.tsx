'use client';

import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { forwardRef } from 'react';

const buttonVariants = cva(
  'inline-flex min-h-10 items-center justify-center gap-2 rounded-xl font-semibold tracking-[.01em] transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-orange focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 active:translate-y-px',
  {
    variants: {
      variant: {
        primary: 'bg-brand-orange text-white shadow-md shadow-orange-500/20 hover:-translate-y-0.5 hover:bg-orange-600 hover:shadow-lg',
        secondary: 'border border-orange-200 bg-orange-50 text-brand-orange hover:bg-orange-100',
        navy: 'bg-brand-navy text-white hover:bg-blue-900',
        destructive: 'bg-red-600 text-white hover:bg-red-700',
        ghost: 'text-brand-navy hover:bg-slate-100',
        outline: 'border border-slate-200 bg-white text-brand-navy hover:border-brand-orange hover:bg-orange-50',
      },
      size: {
        sm: 'h-9 min-h-9 px-3.5 text-xs sm:text-sm',
        md: 'h-11 px-5 text-sm',
        lg: 'h-12 px-7 text-sm sm:text-base',
      },
    },
    defaultVariants: { variant: 'primary', size: 'md' },
  }
);

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, ...props }, ref) => (
  <button ref={ref} className={cn(buttonVariants({ variant, size }), 'max-w-full', className)} {...props} />
));
Button.displayName = 'Button';

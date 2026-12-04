import { cn } from '@/lib/utils';

export function Card({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn('min-w-0 rounded-2xl border border-slate-100 bg-white shadow-[0_6px_24px_rgba(11,31,77,0.055)] transition-shadow duration-200', className)}>
      {children}
    </div>
  );
}

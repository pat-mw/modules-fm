import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

type EmptyStateProps = {
  icon: LucideIcon;
  title: string;
  description: ReactNode;
  footer?: ReactNode;
};

export function EmptyState({ icon: Icon, title, description, footer }: EmptyStateProps) {
  return (
    <div className="border-border/60 bg-card flex flex-col items-center gap-3 rounded-lg border border-dashed px-8 py-16 text-center">
      <div className="bg-muted text-muted-foreground flex size-12 items-center justify-center rounded-full">
        <Icon className="size-6" />
      </div>
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="text-muted-foreground max-w-md text-sm">{description}</p>
      {footer ? <div className="mt-2">{footer}</div> : null}
    </div>
  );
}

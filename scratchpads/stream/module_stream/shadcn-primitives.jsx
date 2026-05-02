// shadcn-primitives.jsx
// Standard shadcn-style primitives. Pure CVA-flavored variants on top
// of shadcn tokens (bg-primary, bg-secondary, text-muted-foreground, etc).
// All components exported to window.

const { useState: _useState, useEffect: _useEffect, useRef: _useRef, useMemo: _useMemo } = React;

const cn = (...args) => args.filter(Boolean).join(" ");

// ── Button ──────────────────────────────────────────────────────────
// Mirrors shadcn/ui Button: variant + size, all classes derive from theme tokens.
const buttonVariants = {
  variant: {
    default:    "bg-primary text-primary-foreground hover:bg-primary/90",
    secondary:  "bg-secondary/10 text-secondary-foreground hover:bg-secondary/15 border border-border/60",
    ghost:      "bg-transparent text-foreground/85 hover:bg-accent/8",
    outline:    "bg-transparent border border-border text-foreground/90 hover:bg-accent/8",
    destructive:"bg-destructive text-destructive-foreground hover:bg-destructive/90",
    link:       "bg-transparent text-foreground underline-offset-4 hover:underline",
  },
  size: {
    default: "h-9 px-4 text-[13px]",
    sm:      "h-8 px-3 text-[12.5px]",
    lg:      "h-11 px-5 text-sm",
    icon:    "h-9 w-9 p-0",
    iconSm:  "h-8 w-8 p-0",
  },
};

const Button = React.forwardRef(({ variant = "default", size = "default", className = "", asChild, children, ...rest }, ref) => (
  <button
    ref={ref}
    className={cn(
      "inline-flex items-center justify-center gap-2 rounded-full font-medium transition-all duration-150 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/30 disabled:opacity-50 disabled:pointer-events-none select-none whitespace-nowrap",
      buttonVariants.variant[variant],
      buttonVariants.size[size],
      className
    )}
    {...rest}
  >
    {children}
  </button>
));

// ── Card ────────────────────────────────────────────────────────────
const Card = ({ className = "", children, ...rest }) => (
  <div className={cn("rounded-xl border border-border/70 bg-card/40 text-card-foreground", className)} {...rest}>
    {children}
  </div>
);
const CardHeader  = ({ className = "", ...p }) => <div className={cn("flex flex-col space-y-1.5 p-5", className)} {...p} />;
const CardTitle   = ({ className = "", ...p }) => <div className={cn("text-base font-semibold leading-none tracking-tight", className)} {...p} />;
const CardContent = ({ className = "", ...p }) => <div className={cn("p-5 pt-0", className)} {...p} />;

// ── Badge ───────────────────────────────────────────────────────────
const badgeVariants = {
  default:  "bg-primary text-primary-foreground",
  secondary:"bg-secondary/10 text-secondary-foreground border border-border",
  outline:  "text-foreground border border-border",
  muted:    "bg-muted/8 text-muted-foreground",
};
const Badge = ({ variant = "secondary", className = "", style, accent, children, ...rest }) => {
  const accentStyle = accent ? {
    background: `color-mix(in oklab, ${accent} 14%, transparent)`,
    color: accent,
    boxShadow: `inset 0 0 0 1px color-mix(in oklab, ${accent} 22%, transparent)`,
  } : undefined;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 h-[22px] px-2.5 rounded-full text-[11px] font-medium",
        accent ? "" : badgeVariants[variant],
        className
      )}
      style={{ ...accentStyle, ...style }}
      {...rest}
    >
      {children}
    </span>
  );
};

// ── Input ───────────────────────────────────────────────────────────
const Input = React.forwardRef(({ className = "", type = "text", ...rest }, ref) => (
  <input
    ref={ref}
    type={type}
    className={cn(
      "flex h-9 w-full rounded-md border border-border bg-input/4 px-3 text-[13px] text-foreground placeholder:text-muted-foreground/65 focus:outline-none focus:bg-input/6 focus:border-border/40 transition-colors",
      className
    )}
    {...rest}
  />
));

// ── Separator ───────────────────────────────────────────────────────
const Separator = ({ orientation = "horizontal", className = "" }) => (
  <div
    className={cn(
      "shrink-0 bg-border",
      orientation === "horizontal" ? "h-px w-full" : "w-px h-full",
      className
    )}
  />
);

// ── Tabs (segmented pill control) ───────────────────────────────────
const Tabs = ({ value, onValueChange, className = "", children }) => (
  <div className={cn("inline-flex items-center gap-0.5 bg-card/50 rounded-full p-0.5 border border-border/70", className)}>
    {React.Children.map(children, (child) =>
      React.cloneElement(child, {
        active: child.props.value === value,
        onClick: () => onValueChange && onValueChange(child.props.value),
      })
    )}
  </div>
);
const TabsTrigger = ({ active, onClick, children }) => (
  <button
    onClick={onClick}
    className={cn(
      "h-7 px-3.5 rounded-full text-[12.5px] font-medium transition-all",
      active
        ? "bg-secondary/10 text-foreground shadow-[inset_0_0_0_1px_hsl(var(--border))]"
        : "text-muted-foreground hover:text-foreground/80"
    )}
  >
    {children}
  </button>
);

// ── ToggleGroup (segmented icon group) ──────────────────────────────
const ToggleGroup = ({ value, onValueChange, className = "", children }) => (
  <div className={cn("inline-flex items-center gap-0.5 bg-card/50 rounded-full p-0.5 border border-border/70", className)}>
    {React.Children.map(children, (child) =>
      React.cloneElement(child, {
        active: child.props.value === value,
        onClick: () => onValueChange && onValueChange(child.props.value),
      })
    )}
  </div>
);
const ToggleGroupItem = ({ active, onClick, children }) => (
  <button
    onClick={onClick}
    className={cn(
      "h-7 w-7 rounded-full flex items-center justify-center transition-colors",
      active ? "bg-secondary/10 text-foreground" : "text-muted-foreground/85 hover:text-foreground"
    )}
  >
    {children}
  </button>
);

// ── Select (native, styled) ─────────────────────────────────────────
const Select = ({ className = "", children, ...rest }) => (
  <select
    className={cn(
      "h-8 rounded-full bg-card/50 border border-border/70 text-[12.5px] text-foreground/85 px-3 pr-7 appearance-none focus:outline-none hover:bg-card/70 cursor-pointer",
      className
    )}
    style={{
      backgroundImage: `url("data:image/svg+xml;utf8,<svg xmlns='http://www.w3.org/2000/svg' width='10' height='6' viewBox='0 0 10 6'><path d='M1 1l4 4 4-4' stroke='rgba(255,255,255,0.5)' stroke-width='1.6' fill='none' stroke-linecap='round'/></svg>")`,
      backgroundRepeat: "no-repeat",
      backgroundPosition: "right 10px center",
    }}
    {...rest}
  >
    {children}
  </select>
);

// ── ScrollArea (just adds the scoped scrollbar styles) ──────────────
const ScrollArea = ({ className = "", children, ...rest }) => (
  <div className={cn("scroll-area overflow-auto", className)} {...rest}>
    {children}
  </div>
);

// Exports
Object.assign(window, {
  cn,
  Button, buttonVariants,
  Card, CardHeader, CardTitle, CardContent,
  Badge,
  Input,
  Separator,
  Tabs, TabsTrigger,
  ToggleGroup, ToggleGroupItem,
  Select,
  ScrollArea,
});

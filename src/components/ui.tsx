import type {
  ButtonHTMLAttributes,
  HTMLAttributes,
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from "react";

export function cx(...classes: Array<string | false | null | undefined>) {
  return classes.filter(Boolean).join(" ");
}

export function Card({
  className,
  children,
  ...props
}: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cx(
        "rounded-[18px] border border-line bg-surface shadow-[var(--shadow-card)]",
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}

type ButtonVariant = "primary" | "mango" | "soft" | "ghost" | "danger";
type ButtonSize = "xs" | "sm" | "md";

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-to-br from-brand-mid to-brand text-white shadow-[var(--shadow-btn)] hover:brightness-105 active:scale-[0.99]",
  mango:
    "bg-gradient-to-br from-mango to-mango-warm text-brand-deep shadow-[var(--shadow-mango)] hover:brightness-105 active:scale-[0.99]",
  soft: "bg-soft-green text-brand hover:bg-soft-green-hover",
  ghost: "text-ink-2 hover:bg-soft-green/70 hover:text-brand",
  danger:
    "bg-danger-soft text-danger border border-danger/20 hover:bg-danger/10",
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  xs: "px-2.5 py-1 text-[11px]",
  sm: "px-3.5 py-2 text-xs",
  md: "px-5 py-2.5 text-sm",
};

export function Button({
  variant = "primary",
  size = "md",
  className,
  disabled,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: ButtonSize;
}) {
  return (
    <button
      disabled={disabled}
      className={cx(
        "inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-full font-bold transition disabled:cursor-not-allowed disabled:opacity-60",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className,
      )}
      {...props}
    />
  );
}

type BadgeVariant =
  | "green"
  | "solidGreen"
  | "mango"
  | "neutral"
  | "whatsapp"
  | "warning"
  | "danger";

const BADGE_VARIANTS: Record<BadgeVariant, string> = {
  green: "bg-soft-green text-brand",
  solidGreen: "bg-brand-mid text-white",
  mango: "bg-mango text-brand-deep",
  neutral: "bg-cream text-ink-2 border border-line",
  whatsapp: "bg-whatsapp/15 text-brand",
  warning: "bg-warning/15 text-amber-800",
  danger: "bg-danger-soft text-danger",
};

export function Badge({
  variant = "green",
  className,
  children,
}: {
  variant?: BadgeVariant;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cx(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-bold whitespace-nowrap",
        BADGE_VARIANTS[variant],
        className,
      )}
    >
      {children}
    </span>
  );
}

const FIELD_BASE =
  "w-full rounded-[10px] border-2 border-soft-green bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-ink-3/70 transition focus:border-mango focus:outline-none focus:ring-4 focus:ring-mango/20 disabled:opacity-60";

export function Input({
  className,
  ...props
}: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cx(FIELD_BASE, className)} {...props} />;
}

export function Select({
  className,
  children,
  ...props
}: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select className={cx(FIELD_BASE, className)} {...props}>
      {children}
    </select>
  );
}

export function Textarea({
  className,
  ...props
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cx(FIELD_BASE, "resize-y", className)} {...props} />;
}

export function FieldLabel({
  htmlFor,
  children,
}: {
  htmlFor?: string;
  children: ReactNode;
}) {
  return (
    <label
      htmlFor={htmlFor}
      className="mb-1 block text-[11px] font-extrabold tracking-wider text-ink-2 uppercase"
    >
      {children}
    </label>
  );
}

export function PageHeader({
  title,
  subtitle,
  badge,
  action,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-xl font-extrabold text-ink sm:text-2xl">{title}</h1>
          {badge}
        </div>
        <div className="mt-1.5 h-1 w-10 rounded-full bg-gradient-to-r from-brand-light to-mango" />
        {subtitle && <p className="mt-1.5 text-sm text-ink-2">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon: ReactNode;
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <Card className="flex flex-col items-center px-6 py-12 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-soft-green text-brand">
        {icon}
      </div>
      <h2 className="text-base font-extrabold text-ink">{title}</h2>
      <p className="mt-1.5 max-w-sm text-sm text-ink-3">{description}</p>
      {action && <div className="mt-4">{action}</div>}
    </Card>
  );
}

import { cn } from "@/lib/utils";

interface BadgeProps {
  children: React.ReactNode;
  variant?: "default" | "success" | "warning" | "danger" | "muted";
  size?: "sm" | "md";
  className?: string;
}

export function Badge({ children, variant = "default", size = "sm", className }: BadgeProps) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full font-medium",
        size === "sm" && "px-2 py-0.5 text-xs",
        size === "md" && "px-2.5 py-1 text-sm",
        variant === "default" && "bg-accent/20 text-indigo-300",
        variant === "success" && "bg-emerald-500/20 text-emerald-300",
        variant === "warning" && "bg-amber-500/20 text-amber-300",
        variant === "danger" && "bg-red-500/20 text-red-300",
        variant === "muted" && "bg-surface-4 text-muted",
        className
      )}
    >
      {children}
    </span>
  );
}

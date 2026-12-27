import clsx from "clsx";
import { Crown, Eye, Pencil } from "lucide-react";
import type { DocumentAccessRole } from "@/lib/types";

interface RoleBadgeProps {
  role: DocumentAccessRole;
  className?: string;
}

const ROLE_CONFIG: Record<
  DocumentAccessRole,
  { label: string; styles: string; icon: typeof Crown }
> = {
  OWNER: {
    label: "Owner",
    styles: "bg-amber-50 text-amber-800 ring-amber-200/80",
    icon: Crown,
  },
  EDITOR: {
    label: "Editor",
    styles: "bg-emerald-50 text-emerald-700 ring-emerald-200/80",
    icon: Pencil,
  },
  VIEWER: {
    label: "Viewer",
    styles: "bg-slate-100 text-slate-700 ring-slate-200",
    icon: Eye,
  },
};

export function RoleBadge({ role, className }: RoleBadgeProps) {
  const config = ROLE_CONFIG[role];
  const Icon = config.icon;

  return (
    <span
      className={clsx(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset",
        config.styles,
        className
      )}
    >
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  );
}

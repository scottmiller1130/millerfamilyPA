"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import {
  MessageSquare,
  Mail,
  Calendar,
  Hash,
  LayoutDashboard,
  LogOut,
  Settings,
  Sparkles,
} from "lucide-react";
import { cn, getInitials } from "@/lib/utils";

const NAV = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/dashboard/chat", label: "Assistant", icon: MessageSquare },
  { href: "/dashboard/email", label: "Email", icon: Mail },
  { href: "/dashboard/calendar", label: "Calendar", icon: Calendar },
  { href: "/dashboard/slack", label: "Slack", icon: Hash },
];

export function Sidebar() {
  const pathname = usePathname();
  const { data: session } = useSession();
  const userName = session?.user?.name || "Miller Family";
  const userEmail = session?.user?.email || "";
  const userImage = session?.user?.image;

  return (
    <aside className="flex h-full w-56 flex-col border-r border-border bg-surface-1 px-3 py-4">
      {/* Logo */}
      <div className="mb-6 flex items-center gap-2.5 px-2">
        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent">
          <Sparkles className="h-4 w-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-semibold text-white">Miller PA</p>
          <p className="text-xs text-muted">Personal Assistant</p>
        </div>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-0.5">
        {NAV.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition-all duration-150",
                active
                  ? "bg-accent/20 text-white font-medium"
                  : "text-zinc-400 hover:bg-surface-3 hover:text-zinc-200"
              )}
            >
              <Icon
                className={cn(
                  "h-4 w-4 flex-shrink-0",
                  active ? "text-accent" : "text-zinc-500"
                )}
              />
              {label}
            </Link>
          );
        })}
      </nav>

      {/* User */}
      <div className="border-t border-border pt-3 mt-3 space-y-1">
        <Link
          href="/dashboard/settings"
          className="flex items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-surface-3 hover:text-zinc-200 transition-all duration-150"
        >
          <Settings className="h-4 w-4 text-zinc-500" />
          Settings
        </Link>
        <button
          onClick={() => signOut({ callbackUrl: "/login" })}
          className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm text-zinc-400 hover:bg-surface-3 hover:text-zinc-200 transition-all duration-150"
        >
          <LogOut className="h-4 w-4 text-zinc-500" />
          Sign out
        </button>

        {/* Avatar */}
        <div className="flex items-center gap-3 rounded-lg px-3 py-2 mt-1">
          {userImage ? (
            <img
              src={userImage}
              alt={userName}
              className="h-7 w-7 rounded-full object-cover"
            />
          ) : (
            <div className="flex h-7 w-7 items-center justify-center rounded-full bg-surface-4 text-xs font-semibold text-zinc-300">
              {getInitials(userName)}
            </div>
          )}
          <div className="min-w-0">
            <p className="truncate text-xs font-medium text-zinc-200">{userName}</p>
            <p className="truncate text-xs text-muted">{userEmail}</p>
          </div>
        </div>
      </div>
    </aside>
  );
}

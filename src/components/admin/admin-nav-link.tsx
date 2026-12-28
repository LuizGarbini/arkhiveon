import { Link } from "@tanstack/react-router";
import { ShieldCheck } from "lucide-react";
import { useAdminCapabilities } from "@/lib/admin/use-admin-capabilities";
import { cn } from "@/lib/utils";

/** Link "Console Admin" da sidebar do app: só para admin/Super-Admin. */
export function AdminNavLink({
	isCollapsed = false,
	onNavigate,
}: {
	isCollapsed?: boolean;
	onNavigate?: () => void;
}) {
	const { isPlatformAdmin, isLoading } = useAdminCapabilities();
	if (isLoading || !isPlatformAdmin) return null;

	return (
		<Link
			to="/admin"
			onClick={onNavigate}
			title={isCollapsed ? "Console Admin" : undefined}
			aria-label="Console Admin"
			data-admin-nav-link=""
			className={cn(
				"flex min-h-[44px] items-center gap-2 rounded-lg text-xs font-medium text-muted-foreground transition-colors duration-150 focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:outline-none [@media(hover:hover)]:hover:bg-sidebar-accent/60 [@media(hover:hover)]:hover:text-foreground",
				isCollapsed ? "justify-center" : "px-[11px]",
			)}
		>
			<ShieldCheck className="size-3.5 shrink-0" strokeWidth={1.5} />
			{isCollapsed ? null : <span>Console Admin</span>}
		</Link>
	);
}

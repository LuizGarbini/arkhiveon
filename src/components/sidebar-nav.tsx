import { Link } from "@tanstack/react-router";
import type { LucideIcon } from "lucide-react";
import { Skeleton } from "@/components/ui/skeleton";

interface SidebarNavProps {
	title?: string;
	isCollapsed?: boolean;
	items: {
		to: string;
		label: string;
		Icon: LucideIcon;
		exact?: boolean;
		shortcut?: string;
		/** Rótulo depende de dado ainda não carregado: skeleton no lugar do padrão. */
		labelPending?: boolean;
	}[];
	onItemClick?: () => void;
}

export function SidebarNav({
	title,
	isCollapsed,
	items,
	onItemClick,
}: SidebarNavProps) {
	return (
		<nav aria-label={title}>
			{title && !isCollapsed && (
				<h2 className="mb-1 px-3 text-xs font-medium text-muted-foreground">
					{title}
				</h2>
			)}
			{items.map(({ to, label, Icon, exact, shortcut, labelPending }) => (
				<Link
					key={to}
					to={to}
					aria-keyshortcuts={shortcut}
					onClick={onItemClick}
					activeOptions={{ exact: exact ?? to === "/dashboard" }}
					activeProps={{ className: "bg-primary/10 text-foreground" }}
					inactiveProps={{
						className:
							"text-muted-foreground hover:bg-muted/60 hover:text-foreground",
					}}
					className={`relative flex min-h-[44px] select-none items-center rounded-lg py-2 text-[13px] font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary active:scale-[0.98] motion-reduce:transition-none motion-reduce:active:scale-100 ${isCollapsed ? "justify-center" : "gap-3 px-3"}`}
					title={isCollapsed && !labelPending ? label : undefined}
					aria-label={labelPending ? "Carregando seção do mundo" : undefined}
				>
					{({ isActive }) => (
						<>
							<Icon
								aria-hidden="true"
								className={`size-4 shrink-0 ${isActive ? "text-primary" : ""}`}
								strokeWidth={isActive ? 2 : 1.75}
							/>
							<span
								className={
									isCollapsed ? "sr-only" : "min-w-0 [overflow-wrap:anywhere]"
								}
							>
								{labelPending ? (
									<Skeleton
										aria-hidden="true"
										className="dashboard-skeleton inline-block h-3 w-24 align-middle"
									/>
								) : (
									label
								)}
							</span>
						</>
					)}
				</Link>
			))}
		</nav>
	);
}

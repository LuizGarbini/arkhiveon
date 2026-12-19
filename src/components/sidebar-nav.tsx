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

/**
 * Menu no padrão do Efferd Dashboard 6 (sidebar do shadcn): grupo com
 * rótulo em caixa normal, linhas de 44px (tamanho do Arkhiveon atual), raio 8px. O ativo é a linha
 * preenchida com texto e ícone claros, sem cor de destaque.
 */
export function SidebarNav({
	title,
	isCollapsed,
	items,
	onItemClick,
}: SidebarNavProps) {
	return (
		<nav aria-label={title}>
			{title && (
				<h2
					className={`flex items-center overflow-hidden px-2 text-xs font-medium text-foreground/70 transition-[height,opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
						isCollapsed
							? "h-0 -translate-x-2 opacity-0"
							: "h-8 translate-x-0 opacity-100"
					}`}
				>
					{title}
				</h2>
			)}
			<div className="flex flex-col">
				{items.map(({ to, label, Icon, exact, shortcut, labelPending }) => (
					<Link
						key={to}
						to={to}
						aria-keyshortcuts={shortcut}
						onClick={onItemClick}
						activeOptions={{
							exact: exact ?? to === "/dashboard",
							includeSearch: false,
						}}
						activeProps={{ className: "bg-sidebar-accent text-foreground" }}
						inactiveProps={{
							className:
								"text-muted-foreground [@media(hover:hover)]:hover:bg-sidebar-accent/60 [@media(hover:hover)]:hover:text-foreground",
						}}
						className={`group/nav relative flex h-11 items-center rounded-lg text-sm font-medium transition-[background-color,color,padding,gap] duration-200 ease-[cubic-bezier(0.16,1,0.3,1)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring ${
							isCollapsed ? "justify-center gap-0 px-0" : "gap-2.5 px-3"
						}`}
						title={isCollapsed && !labelPending ? label : undefined}
						aria-label={labelPending ? "Carregando seção do mundo" : undefined}
					>
						{() => (
							<>
								<Icon className="h-4 w-4 shrink-0" />
								<span
									className={`truncate transition-[max-width,opacity,transform] duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] ${
										isCollapsed
											? "max-w-0 -translate-x-2 opacity-0"
											: "max-w-40 translate-x-0 opacity-100"
									}`}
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
			</div>
		</nav>
	);
}

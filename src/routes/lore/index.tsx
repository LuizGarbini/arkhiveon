import { createFileRoute } from "@tanstack/react-router";
import { useDeferredValue, useMemo, useState } from "react";
import { EmptyState } from "@/components/empty-state";
import { RpgTome } from "@/components/icons/rpg-icons";
import { ListLayout } from "@/components/list-layout";
import { LoreCard } from "@/components/lore-card";
import { LoreForm } from "@/components/lore-form";
import { PageHeader } from "@/components/page-header";
import { useRPGStore } from "@/lib/store";
import { useVisibleWorldEntities } from "@/lib/worldbuilding/hooks";

export const Route = createFileRoute("/lore/")({
	component: RouteComponent,
});

const loadingCardKeys = ["lore-1", "lore-2", "lore-3", "lore-4"];

function RouteComponent() {
	const lores = useRPGStore((state) => state.lores);
	const visibleLores = useVisibleWorldEntities(lores);
	const [searchQuery, setSearchQuery] = useState("");
	const [activeFilters, setActiveFilters] = useState<Record<string, string>>({
		category: "all",
	});
	const deferredSearchQuery = useDeferredValue(searchQuery);

	const filterGroups = useMemo(
		() => [
			{
				id: "category",
				label: "Categoria da Lore",
				options: [
					{ value: "history", label: "História & Cronologia", icon: "📜" },
					{ value: "religion", label: "Religião & Deuses", icon: "⚡" },
					{ value: "magic", label: "Arcanismo & Magia", icon: "🔮" },
					{ value: "legend", label: "Mitos & Lendas", icon: "📖" },
					{ value: "secret", label: "Segredo & Arquivo Oculto", icon: "👁️" },
				],
			},
		],
		[],
	);

	const filteredLores = useMemo(() => {
		const query = deferredSearchQuery.trim().toLowerCase();
		return visibleLores.filter((lore) => {
			const matchesQuery =
				!query ||
				[lore.title, lore.category, lore.content]
					.filter(Boolean)
					.join(" ")
					.toLowerCase()
					.includes(query);

			const matchesCategory =
				!activeFilters.category ||
				activeFilters.category === "all" ||
				lore.category === activeFilters.category;

			return matchesQuery && matchesCategory;
		});
	}, [visibleLores, deferredSearchQuery, activeFilters]);

	const isLoading = useRPGStore((state) => state.isLoadingRemote);

	return (
		<div className="w-full">
			<PageHeader
				title="Lore & Notas"
				description="Arquivo de histórias, mitos e conhecimentos ocultos"
				Icon={RpgTome}
				iconColor="text-muted-foreground"
				eyebrow="Arkhiveon"
				count={visibleLores.length}
				action={<LoreForm />}
			/>

			<div className="px-6 pb-10 sm:px-8">
				<div className="mx-auto flex w-full max-w-7xl flex-col gap-5">
					<ListLayout
						onSearch={setSearchQuery}
						searchPlaceholder="Buscar lore por título, categoria, conteúdo..."
						filterGroups={filterGroups}
						activeFilters={activeFilters}
						onFilterChange={(id, val) =>
							setActiveFilters((prev) => ({ ...prev, [id]: val }))
						}
						onClearFilters={() => setActiveFilters({ category: "all" })}
					/>

					<div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
						{isLoading
							? loadingCardKeys.map((key, i) => (
									<div
										key={key}
										className="t-stagger-item"
										style={{ "--stagger-index": i } as React.CSSProperties}
									>
										<LoreCard isLoading />
									</div>
								))
							: filteredLores.map((lore, i) => (
									<div
										key={lore.id}
										className="t-stagger-item"
										style={{ "--stagger-index": i } as React.CSSProperties}
									>
										<LoreCard lore={lore} />
									</div>
								))}
						{!isLoading && filteredLores.length === 0 && (
							<EmptyState
								Icon={RpgTome}
								title="Nenhum registro de lore"
								description="Comece a escrever a história e a mitologia do seu mundo."
							/>
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

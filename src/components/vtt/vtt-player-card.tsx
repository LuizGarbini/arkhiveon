import { Locate } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import type { StudioToken } from "@/components/vtt-v2/studio-table-model";
import { cn } from "@/lib/utils";
import { visibleHpLabel } from "@/lib/vtt/character-hp";
import { tokenInitials } from "@/lib/vtt/token-initials";
import { FigurePreview } from "./vtt-token-figure-select";

export function VTTPlayerCard({
	token,
	onLocate,
	onSheet,
}: {
	token: Pick<
		StudioToken,
		"name" | "figure" | "portrait" | "identityPortrait" | "vitals"
	>;
	onLocate: () => void;
	onSheet: () => void;
}) {
	const photo = token.identityPortrait ?? token.portrait;
	const hp = token.vitals && token.vitals.max > 0 ? token.vitals : undefined;
	// A mesma regra da ficha e do ajuste de PV mantém o máximo privado.
	const health = hp && visibleHpLabel(hp.current, hp.max, !hp.fromSheet);
	const low = hp && hp.current <= hp.max / 4;
	const locate = `Localizar ${token.name}`;

	return (
		<div
			data-vtt-player-card=""
			className="@container flex w-[330px] min-w-0 max-w-full items-center gap-1.5"
		>
			<Button
				type="button"
				size="touch"
				variant="ghost"
				className="min-w-0 flex-1 justify-start gap-2 px-1 text-left active:scale-[0.98]"
				onClick={onLocate}
				aria-label={locate}
				aria-description={
					hp
						? `${health} PV${hp.temporary > 0 ? `, mais ${hp.temporary} PV temporários` : ""}`
						: undefined
				}
				title={locate}
			>
				<Avatar
					key={photo}
					aria-hidden="true"
					className="size-[38px] overflow-hidden bg-card-elevated ring-1 ring-border"
				>
					{photo && (
						<AvatarImage src={photo} alt="" className="object-center" />
					)}
					<AvatarFallback className="text-xs text-foreground">
						{token.figure ? (
							<FigurePreview compact figure={token.figure} />
						) : (
							tokenInitials(token.name)
						)}
					</AvatarFallback>
				</Avatar>
				<span className="flex min-w-0 flex-1 flex-col gap-0.5">
					<span className="truncate text-sm font-semibold leading-4 text-foreground">
						{token.name}
					</span>
					{hp ? (
						<>
							<span className="truncate text-[11px] font-medium leading-4 tabular-nums text-muted-foreground @[270px]:text-[12px]">
								PV{" "}
								<span className={low ? "text-destructive" : "text-foreground"}>
									{health}
								</span>
								{hp.temporary > 0 && (
									<span className="ml-1 text-primary">
										+{hp.temporary}
										<span className="hidden @[270px]:inline"> temp</span>
									</span>
								)}
							</span>
							<span
								aria-hidden="true"
								className="flex h-1 overflow-hidden rounded-full bg-muted"
							>
								<span
									className={cn(
										"rounded-full transition-[width] duration-150 motion-reduce:transition-none",
										low ? "bg-destructive" : "bg-primary",
									)}
									style={{
										width: `${Math.max(0, Math.min(100, (hp.current / hp.max) * 100))}%`,
									}}
								/>
							</span>
						</>
					) : (
						<span className="truncate text-xs font-medium text-muted-foreground">
							Localizar no mapa
						</span>
					)}
				</span>
				<span
					aria-hidden="true"
					data-vtt-locate=""
					className="flex shrink-0 items-center gap-1.5 text-xs text-primary"
				>
					<Locate className="size-4" />
					{hp && <span className="hidden @[306px]:inline">Localizar</span>}
				</span>
			</Button>
			<Button
				type="button"
				size="touch"
				variant="secondary"
				className="px-2.5 active:scale-[0.98]"
				aria-label={`Abrir ficha de ${token.name}`}
				onClick={onSheet}
			>
				Ficha
			</Button>
		</div>
	);
}

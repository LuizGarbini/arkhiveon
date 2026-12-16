import {
	Tooltip,
	TooltipContent,
	TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";
import { canSeeTokenStatus, conditionDef } from "@/lib/vtt/conditions";
import { StatusIcon } from "@/lib/vtt/status-icons";
import { useVTTStore } from "@/lib/vtt/vtt-store";

/**
 * Tooltip do DS com o nome e os status do token sob o ponteiro (no toque, do
 * token tocado). O canvas só
 * marca `hoveredStatusTokenId`; a âncora é um ponto fixo no topo do token.
 */
export function VTTTokenStatusTooltip({
	visibleIds,
}: {
	/** Quem esta pessoa vê agora: o nome não acompanha ninguém até o escuro. */
	visibleIds: ReadonlySet<string>;
}) {
	const token = useVTTStore((s) =>
		s.hoveredStatusTokenId
			? (s.tokens.find((t) => t.id === s.hoveredStatusTokenId) ?? null)
			: null,
	);
	const gridSize = useVTTStore(
		(s) => s.scenes.find((sc) => sc.id === s.activeSceneId)?.gridSize ?? 70,
	);
	const vx = useVTTStore((s) => s.viewport.x);
	const vy = useVTTStore((s) => s.viewport.y);
	const scale = useVTTStore((s) => s.viewport.scale);
	const dragging = useVTTStore((s) => s.draggedTokenId !== null);
	const isGM = useVTTStore((s) => s.isGM);

	if (
		!token ||
		dragging ||
		!visibleIds.has(token.id) ||
		!canSeeTokenStatus(token, isGM)
	)
		return null;
	// No tooltip vão todos os status (inclusive os que viraram "+N").
	const defs = [...new Set(token.conditions ?? [])]
		.filter((id) => id.trim())
		.map(conditionDef);

	const radius = ((token.sizeCells * gridSize) / 2) * scale;
	const left = token.x * scale + vx;
	const top = token.y * scale + vy - radius;

	return (
		// O nome só informa: o toque passa para a peça ou o botão que está atrás.
		<Tooltip open disableHoverablePopup>
			<TooltipTrigger
				render={
					<span
						aria-hidden
						data-testid="token-status-anchor"
						className="pointer-events-none fixed size-px"
						style={{ left, top }}
					/>
				}
			/>
			<TooltipContent side="top" sideOffset={8} className="pointer-events-none">
				<span className={cn("text-xs", defs.length > 0 && "mr-1.5")}>
					{token.name}
				</span>
				<span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
					{defs.map((d, i) => (
						<span
							key={d.id}
							data-status-label
							className="inline-flex items-center gap-1"
						>
							{i > 0 ? <span aria-hidden>· </span> : null}
							<StatusIcon name={d.icon} size={14} />
							{d.label}
						</span>
					))}
				</span>
			</TooltipContent>
		</Tooltip>
	);
}

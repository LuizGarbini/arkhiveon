import { BookOpen } from "lucide-react";
import type { CSSProperties } from "react";
import { Button } from "@/components/ui/button";
import type { StudioDiscoveryMarker } from "@/components/vtt-v2/studio-discovery";
import { cn } from "@/lib/utils";

/** Margem esquerda livre: no celular, as ferramentas ocupam o canto. */
export const markerEdge = () => (window.innerWidth < 1024 ? 72 : 12);

/** Pista ou passagem no mapa, igual na planta e na vista 3D. */
export function VTTMapMarker({
	marker: { label, short, read, onInspect },
	className,
	style,
}: {
	marker: StudioDiscoveryMarker;
	className?: string;
	style?: CSSProperties;
}) {
	return (
		<Button
			type="button"
			size={read ? "icon-touch" : "touch"}
			variant="secondary"
			className={cn(
				"pointer-events-auto max-w-[min(18rem,calc(100vw-6rem))] border-primary/50 bg-card/95 shadow-lg",
				read && "rounded-full text-primary",
				className,
			)}
			style={style}
			title={label}
			aria-label={read || short ? label : undefined}
			onClick={onInspect}
		>
			{read ? (
				<BookOpen aria-hidden="true" className="size-4" />
			) : (
				<span className="truncate">{short ?? label}</span>
			)}
		</Button>
	);
}

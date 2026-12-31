import { cn } from "@/lib/utils";

/**
 * Silhueta de cada dado de mesa, vista de cima. Desenho próprio, em traço,
 * para os botões de rolar e os cartões do chat.
 */
const SHAPES: Record<number, string> = {
	4: "M16 3.5 29 27H3z",
	6: "M6 6h20v20H6z",
	8: "M16 2.5 29.5 16 16 29.5 2.5 16z",
	10: "M16 2.5 28.5 13 16 29.5 3.5 13z",
	12: "M16 2.5 29 11.9 24 27.5H8L3 11.9z",
	20: "M16 2 28.2 9v14L16 30 3.8 23V9z",
};

/** Arestas internas que dão volume ao dado. */
const FACETS: Record<number, string> = {
	4: "M16 3.5V20M16 20 3 27M16 20l13 7",
	6: "",
	8: "M2.5 16h27",
	10: "M3.5 13 16 18.5 28.5 13M16 18.5v11",
	12: "M16 2.5v6.2M3 11.9l6 2.1M29 11.9 23 14M8 27.5l3-7.5M24 27.5l-3-7.5M9 14l7-5.3 7 5.3-2 6h-10z",
	20: "M16 9 7 21.5h18zM16 2v7M3.8 9 16 9 28.2 9M3.8 9 7 21.5M28.2 9 25 21.5M3.8 23 7 21.5M28.2 23 25 21.5M16 30 7 21.5M16 30 25 21.5",
};

export function VTTDieIcon({
	faces,
	className,
	showValue,
}: {
	faces: number;
	className?: string;
	/** Número escrito na face, quando o dado mostra um resultado. */
	showValue?: number | string;
}) {
	const percentile = faces === 100;
	const shape = SHAPES[percentile ? 10 : faces] ?? SHAPES[20];
	const facets = FACETS[percentile ? 10 : faces] ?? "";
	return (
		<svg
			viewBox="0 0 32 32"
			aria-hidden="true"
			className={cn("shrink-0 overflow-visible", className)}
			fill="none"
			stroke="currentColor"
			strokeLinejoin="round"
			strokeLinecap="round"
		>
			{percentile && (
				<path
					d={SHAPES[10]}
					transform="translate(5 -3) scale(0.82)"
					strokeWidth={1.6}
					opacity={0.45}
				/>
			)}
			<path
				d={shape}
				strokeWidth={1.8}
				fill="currentColor"
				fillOpacity={0.12}
			/>
			{facets && <path d={facets} strokeWidth={1.1} opacity={0.55} />}
			{showValue !== undefined && (
				<text
					x="16"
					y={faces === 4 ? 22.5 : faces === 10 || percentile ? 15.5 : 17}
					textAnchor="middle"
					dominantBaseline="middle"
					fill="currentColor"
					stroke="none"
					fontSize={String(showValue).length > 2 ? 8 : 10.5}
					fontWeight={700}
				>
					{showValue}
				</text>
			)}
		</svg>
	);
}

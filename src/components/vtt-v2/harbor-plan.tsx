import {
	HARBOR_DEPTH,
	HARBOR_WIDTH,
	type HarborLayout,
	type HarborPoint,
} from "./harbor-layout";

export function HarborPlan({
	layout,
	activeHouse,
	stroke,
}: {
	layout: HarborLayout;
	activeHouse?: string;
	stroke?: HarborPoint[];
}) {
	const { bridge, channel, houses, boats } = layout;
	const waterOutline = [
		...channel.map(({ left, z }) => `${left},${z}`),
		...[...channel].reverse().map(({ right, z }) => `${right},${z}`),
	].join(" ");
	return (
		<svg
			viewBox={`${-HARBOR_WIDTH / 2} ${-HARBOR_DEPTH / 2} ${HARBOR_WIDTH} ${HARBOR_DEPTH}`}
			className="size-full"
			role="img"
			aria-label="Planta do cais, com ponte, margens, edifícios e barcos"
		>
			<rect
				x={-HARBOR_WIDTH / 2}
				y={-HARBOR_DEPTH / 2}
				width={HARBOR_WIDTH}
				height={HARBOR_DEPTH}
				className="fill-muted"
			/>
			{[-10, -5, 0, 5, 10].map((row) => (
				<line
					key={row}
					x1={-HARBOR_WIDTH / 2}
					x2={HARBOR_WIDTH / 2}
					y1={row}
					y2={row}
					strokeWidth={0.055}
					className="stroke-foreground/18"
				/>
			))}
			<polygon
				points={waterOutline}
				strokeWidth={0.18}
				className="fill-primary/30 stroke-primary/70"
			/>
			<rect
				x={bridge.left}
				y={bridge.z - bridge.depth / 2}
				width={bridge.right - bridge.left}
				height={bridge.depth}
				rx={0.15}
				className="fill-primary/75"
			/>
			{houses.map(({ id, x, z, width, depth }) => (
				<rect
					key={id}
					x={x - width / 2}
					y={z - depth / 2}
					width={width}
					height={depth}
					rx={0.22}
					strokeWidth={0.18}
					className={
						id === activeHouse
							? "fill-primary stroke-foreground"
							: "fill-foreground/48 stroke-foreground/22"
					}
				/>
			))}
			{boats.map(({ x, z, rotation }) => (
				<ellipse
					key={`${x},${z}`}
					cx={x}
					cy={z}
					rx={0.57}
					ry={1.23}
					transform={`rotate(${(-rotation * 180) / Math.PI} ${x} ${z})`}
					className="fill-foreground/65"
				/>
			))}
			{stroke && (
				<polyline
					points={stroke.map(({ x, z }) => `${x},${z}`).join(" ")}
					strokeWidth={0.28}
					strokeLinecap="round"
					strokeLinejoin="round"
					className="fill-none stroke-primary"
				/>
			)}
		</svg>
	);
}

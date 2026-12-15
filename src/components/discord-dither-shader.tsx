import { Dithering } from "@paper-design/shaders-react";
import { useEffect, useRef, useState } from "react";

export function DiscordDitherShader() {
	const container = useRef<HTMLDivElement>(null);
	const [playing, setPlaying] = useState(false);

	useEffect(() => {
		if (!container.current) return;
		const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
		let visible = true;
		const sync = () => setPlaying(visible && !motion.matches);
		const observer =
			typeof IntersectionObserver === "undefined"
				? null
				: new IntersectionObserver(([entry]) => {
						visible = entry.isIntersecting;
						sync();
					});
		observer?.observe(container.current);
		motion.addEventListener("change", sync);
		sync();
		return () => {
			observer?.disconnect();
			motion.removeEventListener("change", sync);
		};
	}, []);

	return (
		<div
			ref={container}
			aria-hidden="true"
			className="scene-gradient pointer-events-none absolute inset-0 z-0 overflow-hidden"
		>
			<Dithering
				colorBack="#0e051c"
				colorFront="#5865F2"
				shape="swirl"
				type="4x4"
				speed={playing ? 0.4 : 0}
				scale={0.85}
				size={2}
				className="h-full w-full opacity-65"
			/>
		</div>
	);
}

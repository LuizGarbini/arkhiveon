import { ArrowUpRight } from "lucide-react";
import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { isLitePerformanceMode } from "@/lib/performance-mode";

const LazyDiscordDitherShader = lazy(() =>
	import("@/components/discord-dither-shader").then((m) => ({
		default: m.DiscordDitherShader,
	})),
);

function DiscordFallbackGradient() {
	return (
		<div
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 z-0 overflow-hidden"
			style={{
				background: `
					radial-gradient(ellipse 70% 60% at 85% 50%, rgba(88, 101, 242, 0.25) 0%, transparent 60%),
					radial-gradient(ellipse 60% 80% at 15% 30%, rgba(139, 92, 246, 0.2) 0%, transparent 55%),
					linear-gradient(135deg, #0b0417 0%, #130728 50%, #0d041c 100%)
				`,
			}}
		/>
	);
}

function scheduleIdle(callback: () => void) {
	if (typeof window.requestIdleCallback === "function") {
		const id = window.requestIdleCallback(callback, { timeout: 1200 });
		return () => window.cancelIdleCallback(id);
	}

	const id = window.setTimeout(callback, 200);
	return () => window.clearTimeout(id);
}

function isWebGLSupported(): boolean {
	if (typeof window === "undefined") return false;
	try {
		if (!window.WebGLRenderingContext) return false;
		const canvas = document.createElement("canvas");
		const gl = canvas.getContext("webgl");
		// Libera o contexto de teste na hora: o Chrome mantém poucos vivos (~16).
		gl?.getExtension("WEBGL_lose_context")?.loseContext();
		return !!gl;
	} catch (_e) {
		return false;
	}
}

/** Liga o shader só com WebGL, fora do modo leve e com o navegador ocioso. */
function useDiscordShader<T extends HTMLElement>() {
	const [enableShader, setEnableShader] = useState(false);
	const asideRef = useRef<T>(null);

	useEffect(() => {
		const aside = asideRef.current;
		let cancelIdle: (() => void) | undefined;

		function sync() {
			cancelIdle?.();
			cancelIdle = undefined;

			if (isLitePerformanceMode() || !isWebGLSupported()) {
				setEnableShader(false);
				return;
			}

			cancelIdle = scheduleIdle(() => {
				setEnableShader(true);
			});
		}

		sync();

		const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
		motionQuery.addEventListener("change", sync);
		window.addEventListener("arkhiveon-performance-mode-change", sync);
		window.addEventListener("storage", sync);

		return () => {
			cancelIdle?.();
			motionQuery.removeEventListener("change", sync);
			window.removeEventListener("arkhiveon-performance-mode-change", sync);
			window.removeEventListener("storage", sync);
			// O shader cancela o próprio rAF ao desmontar; aqui o contexto WebGL
			// é liberado na hora, em vez de esperar o GC.
			for (const canvas of aside?.querySelectorAll("canvas") ?? []) {
				canvas
					.getContext("webgl2")
					?.getExtension("WEBGL_lose_context")
					?.loseContext();
			}
		};
	}, []);

	return { enableShader, ref: asideRef };
}

/**
 * Só o fundo animado (dither do Discord + véu escuro), para preencher um
 * contêiner `relative overflow-hidden`. O conteúdo vai por cima com z-[2].
 */
export function DiscordDitherBackdrop() {
	const { enableShader, ref } = useDiscordShader<HTMLDivElement>();
	return (
		<div
			ref={ref}
			aria-hidden="true"
			className="pointer-events-none absolute inset-0 z-0"
		>
			{enableShader ? (
				<Suspense fallback={<DiscordFallbackGradient />}>
					<LazyDiscordDitherShader />
				</Suspense>
			) : (
				<DiscordFallbackGradient />
			)}
			<div className="absolute inset-0 z-[1] bg-linear-to-t from-black/75 via-black/45 to-black/25" />
		</div>
	);
}

export function DiscordDitherBanner() {
	const { enableShader, ref: asideRef } = useDiscordShader<HTMLElement>();

	return (
		<aside
			ref={asideRef}
			aria-label="Comunidade Discord"
			className="group relative overflow-hidden rounded-2xl border border-[#5865F2]/40 bg-[#0e051c] p-4 sm:p-5 shadow-lg shadow-black/20 transition-all duration-150 ease-out hover:border-[#5865F2]/70"
		>
			{/* Dithering Shader with Fallback */}
			{enableShader ? (
				<Suspense fallback={<DiscordFallbackGradient />}>
					<LazyDiscordDitherShader />
				</Suspense>
			) : (
				<DiscordFallbackGradient />
			)}

			{/* Soft vignette */}
			<div
				aria-hidden="true"
				className="pointer-events-none absolute inset-0 z-[1] bg-linear-to-r from-black/68 via-black/38 via-60% to-black/30"
			/>

			{/* Content */}
			<div className="relative z-[2] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
				<div className="flex items-center gap-3.5 min-w-0">
					<div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#5865F2]/40 bg-[#5865F2]/20 text-[#5865F2] shadow-inner backdrop-blur-md group-hover:scale-105 transition-transform">
						<DiscordIcon className="h-5 w-5 fill-current text-[#7289DA] group-hover:text-white transition-colors" />
					</div>
					<div className="min-w-0">
						{/* Até 400px a Cinzel joga o selo para a 2ª linha (~22px). A base
						    cheia reserva essa quebra antes da fonte; acima disso o
						    título cabe numa linha e a troca de fonte não muda a altura. */}
						<div className="flex flex-wrap items-center gap-x-2 gap-y-1 max-[400px]:min-h-[calc(1.75rem+15.5px)]">
							<h3 className="max-[400px]:basis-full font-display text-sm font-bold text-white tracking-tight">
								Comunidade Arkhiveon
							</h3>
							<span className="rounded-full border border-[#5865F2]/40 bg-[#5865F2]/20 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-purple-200 backdrop-blur-md">
								Discord Oficial
							</span>
						</div>
						<p className="text-xs text-white/75 mt-0.5 max-w-xl">
							Conecte-se com mestres e jogadores, compartilhe fichas, mapas e
							tire dúvidas da mesa.
						</p>
					</div>
				</div>

				<a
					href="https://discord.gg/64jBCNfzvd"
					target="_blank"
					rel="noopener noreferrer"
					className="inline-flex w-full shrink-0 select-none items-center justify-center gap-1.5 rounded-xl bg-[#5865F2] px-4 py-2 text-xs font-bold text-white shadow-md shadow-[#5865F2]/30 transition-colors duration-150 hover:bg-[#4752C4] focus-visible:ring-2 focus-visible:ring-ring sm:w-auto pointer-coarse:min-h-[44px]"
				>
					<span>Entrar no Discord</span>
					<ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
				</a>
			</div>
		</aside>
	);
}

function DiscordIcon(props: React.SVGProps<SVGSVGElement>) {
	return (
		<svg
			viewBox="0 0 127.14 96.36"
			role="img"
			aria-label="Discord Logo"
			{...props}
		>
			<path d="M107.7,8.07A105.15,105.15,0,0,0,77.26,0a77.19,77.19,0,0,0-3.3,6.83A96.67,96.67,0,0,0,52.8,6.83,77.19,77.19,0,0,0,49.5,0,105.15,105.15,0,0,0,19.06,8.07C3.58,31.21-1.92,53.7,1,75.87a107.94,107.94,0,0,0,32,16.15,86.23,86.23,0,0,0,6.72-11A72.82,72.82,0,0,1,25,74.55c.9-.66,1.8-1.34,2.66-2a74.75,74.75,0,0,0,79,0c.87.69,1.76,1.37,2.66,2a72.82,72.82,0,0,1-14.73,6.51,86.23,86.23,0,0,0,6.72,11,107.94,107.94,0,0,0,32-16.15C129.8,49.12,123.63,26.83,107.7,8.07ZM42.45,65.69C36.18,65.69,31,60,31,53S36.18,40.36,42.45,40.36,53.83,46,53.83,53,48.72,65.69,42.45,65.69Zm42.24,0C78.41,65.69,73.24,60,73.24,53S78.35,40.36,84.69,40.36,96.07,46,96.07,53,91,65.69,84.69,65.69Z" />
		</svg>
	);
}

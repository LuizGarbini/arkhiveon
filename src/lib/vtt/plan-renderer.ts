import { Application } from "pixi.js";
import { notePixiBoot } from "./ping-latency";

/** Só a montagem que sobrevive até o próximo quadro reserva um contexto gráfico. */
export function startPlanRenderer(
	host: HTMLElement,
	attach: (app: Application) => void,
	onFailure: (failed: true) => void,
) {
	let closed = false;
	let mounted: Application | undefined;
	const contextLost = () => {
		if (!closed) onFailure(true);
	};
	async function start() {
		if (closed) return;
		const app = new Application();
		try {
			await app.init({
				resizeTo: host,
				backgroundAlpha: 0,
				antialias: true,
				resolution: window.devicePixelRatio || 1,
				autoDensity: true,
			});
		} catch (error) {
			// O Pixi pode falhar antes de criar o renderer e os plugins.
			if (app.renderer) app.destroy(true, { children: true });
			else app.stage?.destroy({ children: true });
			throw error;
		}
		notePixiBoot();
		if (closed) {
			app.destroy(true, { children: true });
			return;
		}
		mounted = app;
		app.canvas.addEventListener("webglcontextlost", contextLost);
		host.appendChild(app.canvas);
		attach(app);
	}

	const frame = requestAnimationFrame(() => {
		void start().catch((error: unknown) => {
			if (closed) return;
			console.error("Falha ao iniciar a planta da mesa", error);
			onFailure(true);
		});
	});
	return () => {
		closed = true;
		cancelAnimationFrame(frame);
		if (mounted) {
			mounted.canvas.removeEventListener("webglcontextlost", contextLost);
			mounted.destroy(true, { children: true });
			mounted = undefined;
		}
	};
}

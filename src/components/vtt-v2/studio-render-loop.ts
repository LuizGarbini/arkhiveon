export type StudioCadence = "idle" | "ambient" | "interactive";

// Acorda um pouco antes do prazo para pegar o próximo frame do navegador.
const AMBIENT_FRAME_LEAD_MS = 6;

export function createStudioRenderLoop({
	request,
	cancel,
	cadence,
	ambientInterval = () => 31,
	now = () => performance.now(),
	delay = (callback, milliseconds) => window.setTimeout(callback, milliseconds),
	clearDelay = (timer) => window.clearTimeout(timer),
	render,
}: {
	request: (callback: FrameRequestCallback) => number;
	cancel: (frame: number) => void;
	cadence: () => StudioCadence;
	ambientInterval?: () => number;
	now?: () => number;
	delay?: (callback: () => void, milliseconds: number) => number;
	clearDelay?: (timer: number) => void;
	render: (time: number) => void;
}) {
	let frame: number | null = null;
	let wait: number | null = null;
	let lastRender = -Infinity;
	let dirty = false;
	let visible = true;
	let disposed = false;

	function schedule() {
		if (disposed || !visible || frame !== null || wait !== null) return;
		const mode = cadence();
		if (!dirty && mode === "idle") return;

		if (!dirty && mode === "ambient") {
			const remaining =
				lastRender + ambientInterval() - now() - AMBIENT_FRAME_LEAD_MS;
			if (remaining > 0) {
				wait = delay(() => {
					wait = null;
					schedule();
				}, Math.ceil(remaining));
				return;
			}
		}
		frame = request(draw);
	}

	function draw(time: number) {
		frame = null;
		if (disposed || !visible) return;

		const mode = cadence();
		if (
			dirty ||
			mode === "interactive" ||
			(mode === "ambient" && time - lastRender >= ambientInterval())
		) {
			dirty = false;
			lastRender = time;
			render(time);
		}
		schedule();
	}

	function cancelWait() {
		if (wait !== null) clearDelay(wait);
		wait = null;
	}

	function cancelPending() {
		cancelWait();
		if (frame !== null) cancel(frame);
		frame = null;
	}

	return {
		invalidate() {
			dirty = true;
			cancelWait();
			schedule();
		},
		setVisible(next: boolean) {
			if (next === visible) return;
			visible = next;
			if (!next) {
				cancelPending();
				return;
			}
			dirty = true;
			schedule();
		},
		dispose() {
			disposed = true;
			cancelPending();
		},
	};
}

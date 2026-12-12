export type StudioCadence = "idle" | "ambient" | "interactive";

export function createStudioRenderLoop({
	request,
	cancel,
	cadence,
	ambientInterval = () => 31,
	render,
}: {
	request: (callback: FrameRequestCallback) => number;
	cancel: (frame: number) => void;
	cadence: () => StudioCadence;
	ambientInterval?: () => number;
	render: (time: number) => void;
}) {
	let frame: number | null = null;
	let lastRender = -Infinity;
	let dirty = false;
	let visible = true;
	let disposed = false;

	function schedule() {
		if (
			!disposed &&
			visible &&
			frame === null &&
			(dirty || cadence() !== "idle")
		)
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

	function cancelPending() {
		if (frame !== null) cancel(frame);
		frame = null;
	}

	return {
		invalidate() {
			dirty = true;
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

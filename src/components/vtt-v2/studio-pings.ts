import type { Camera, Vector3 } from "three";
import { PING_KIND_TEXT_CLASS } from "@/components/vtt/ping-kind-ui";
import { normalizePingKind, pingKindInfo, pingTtl } from "@/lib/vtt/ping-kinds";
import type { ActivePing } from "@/lib/vtt/ping-queue";

export function insideCamera(point: Vector3) {
	return (
		Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1 && Math.abs(point.z) <= 1
	);
}

function pingMarker(ping: ActivePing) {
	const kind = normalizePingKind(ping.kind);
	const marker = document.createElement("div");
	marker.className =
		"absolute flex size-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center";
	const ripple = document.createElement("span");
	ripple.className =
		"absolute inset-0 rounded-full border border-current motion-safe:animate-ping [animation-iteration-count:2]";
	const reticle = document.createElement("span");
	reticle.className =
		"absolute inset-0 rounded-full border-2 border-current bg-background/75 ring-2 ring-background/60";
	const dot = document.createElement("span");
	dot.className = "z-10 size-1.5 rounded-full bg-current";
	const label = document.createElement("span");
	label.className =
		"absolute w-max max-w-40 truncate rounded-md border border-border/70 bg-card/95 px-2 py-1 text-xs font-semibold shadow-md";
	label.textContent = pingKindInfo(kind).label;
	const author = document.createElement("bdi");
	author.className = "font-normal text-muted-foreground";
	author.textContent = ping.userName;
	label.append(" · ", author);
	marker.classList.add(PING_KIND_TEXT_CLASS[kind]);
	marker.append(ripple, reticle, dot, label);
	return { marker, label };
}

export function mountStudioPings(
	host: HTMLDivElement,
	camera: Camera,
	anchor: (ping: ActivePing) => Vector3 | null,
) {
	const overlay = document.createElement("div");
	overlay.className =
		"pointer-events-none absolute inset-0 isolate overflow-hidden";
	overlay.setAttribute("aria-hidden", "true");
	host.append(overlay);

	const markers = new Map<string, ReturnType<typeof pingMarker>>();
	let pings: readonly ActivePing[] = [];
	let expiry: ReturnType<typeof setTimeout> | undefined;

	function paint() {
		for (const ping of pings) {
			const entry = markers.get(ping.id);
			if (!entry) continue;
			const point = anchor(ping)?.project(camera);
			if (!point || !insideCamera(point)) {
				entry.marker.style.display = "none";
				continue;
			}
			entry.marker.style.display = "";
			entry.marker.style.left = `${(point.x + 1) * 50}%`;
			entry.marker.style.top = `${(1 - point.y) * 50}%`;
			entry.label.style.left = point.x < -0.5 ? "50%" : "";
			entry.label.style.right = point.x > 0.5 ? "50%" : "";
			entry.label.style.top = point.y > 0.6 ? "100%" : "";
			entry.label.style.bottom = point.y <= 0.6 ? "100%" : "";
		}
	}

	function update(next: readonly ActivePing[]) {
		clearTimeout(expiry);
		const now = Date.now();
		pings = next.filter((ping) => ping.timestamp + pingTtl(ping.kind) > now);
		const active = new Set(pings.map(({ id }) => id));
		for (const [id, { marker }] of markers) {
			if (active.has(id)) continue;
			marker.remove();
			markers.delete(id);
		}
		let soonest = Infinity;
		for (const ping of pings) {
			soonest = Math.min(soonest, ping.timestamp + pingTtl(ping.kind));
			if (markers.has(ping.id)) continue;
			const entry = pingMarker(ping);
			markers.set(ping.id, entry);
			overlay.append(entry.marker);
		}
		if (Number.isFinite(soonest))
			expiry = setTimeout(() => update(pings), soonest - now);
	}

	return {
		update,
		paint,
		dispose() {
			clearTimeout(expiry);
			markers.clear();
			overlay.remove();
		},
	};
}

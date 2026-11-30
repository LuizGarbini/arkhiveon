import { type RefObject, useLayoutEffect, useRef, useState } from "react";

const targetSelector = [
	'[data-guide-highlight="control"]',
	'[data-guide-highlight="board"]',
	".studio-extra[data-guide-options]:not([open]) > summary",
	".studio-extra[data-guide-options][open] .studio-secret",
].join(",");
const popupSelector =
	'[data-slot="dialog-content"][data-open], [data-slot="select-content"][data-open]';
const inset = 12;
const gap = 14;

type Bounds = { left: number; top: number; right: number; bottom: number };
type Frame = {
	hole: Bounds | null;
	left: number;
	top: number;
	cue?: string;
};

function clip(element: HTMLElement, viewport: Bounds): Bounds | null {
	const rect = element.getBoundingClientRect();
	const result = {
		left: Math.max(rect.left - 4, viewport.left),
		top: Math.max(rect.top - 4, viewport.top),
		right: Math.min(rect.right + 4, viewport.right),
		bottom: Math.min(rect.bottom + 4, viewport.bottom),
	};
	for (
		let parent = element.parentElement;
		parent && parent !== document.body;
		parent = parent.parentElement
	) {
		const { overflowX, overflowY } = getComputedStyle(parent);
		if (overflowX === "visible" && overflowY === "visible") continue;
		const bounds = parent.getBoundingClientRect();
		if (overflowX !== "visible") {
			result.left = Math.max(result.left, bounds.left);
			result.right = Math.min(result.right, bounds.right);
		}
		if (overflowY !== "visible") {
			result.top = Math.max(result.top, bounds.top);
			result.bottom = Math.min(result.bottom, bounds.bottom);
		}
	}
	return result.right > result.left && result.bottom > result.top
		? result
		: null;
}

function place(
	hole: Bounds | null,
	width: number,
	height: number,
	viewWidth: number,
	viewHeight: number,
) {
	const maxX = Math.max(inset, viewWidth - width - inset);
	const maxY = Math.max(inset, viewHeight - height - inset);
	const centerX = (viewWidth - width) / 2;
	const centerY = (viewHeight - height) / 2;
	const x = (value: number) => Math.min(maxX, Math.max(inset, value));
	const y = (value: number) => Math.min(maxY, Math.max(inset, value));
	if (!hole)
		return { left: x(centerX), top: y(viewWidth < 650 ? maxY : centerY) };
	const midX = (hole.left + hole.right - width) / 2;
	const midY = (hole.top + hole.bottom - height) / 2;
	if (viewWidth >= 650 && hole.right + gap <= maxX)
		return { left: hole.right + gap, top: y(midY) };
	if (viewWidth >= 650 && hole.left - gap - width >= inset)
		return { left: hole.left - gap - width, top: y(midY) };
	if (hole.bottom + gap <= maxY)
		return { left: x(midX), top: hole.bottom + gap };
	if (hole.top - gap - height >= inset)
		return { left: x(midX), top: hole.top - gap - height };
	return {
		left: x(midX),
		top: hole.top > viewHeight - hole.bottom ? inset : maxY,
	};
}

function equal(a: Frame | null, b: Frame) {
	return (
		a?.left === b.left &&
		a.top === b.top &&
		a.cue === b.cue &&
		a.hole?.left === b.hole?.left &&
		a.hole?.top === b.hole?.top &&
		a.hole?.right === b.hole?.right &&
		a.hole?.bottom === b.hole?.bottom
	);
}

export function GuideSpotlight({
	root,
	complete,
	children,
}: {
	root: RefObject<HTMLElement | null>;
	complete: boolean;
	children: (cue?: string) => React.ReactNode;
}) {
	const panel = useRef<HTMLDivElement>(null);
	const [frame, setFrame] = useState<Frame | null>(null);
	const previous = useRef<HTMLElement | null>(null);
	const focusedAdvance = useRef(false);

	useLayoutEffect(() => {
		const editor = root.current;
		const card = panel.current;
		if (!editor || !card) return;
		let animation = 0;
		let focusFrame = 0;
		let observed: HTMLElement | null = null;
		const measure = () => {
			if (document.querySelector(popupSelector)) {
				setFrame(null);
				return;
			}
			const target = complete
				? null
				: (Array.from(
						editor.querySelectorAll<HTMLElement>(targetSelector),
					).find(
						(element) =>
							!card.contains(element) && element.getClientRects().length > 0,
					) ?? null);
			if (target !== observed) {
				if (observed) resize.unobserve(observed);
				if (target) resize.observe(target);
				observed = target;
			}
			if (target && target !== previous.current) {
				target.scrollIntoView({ block: "center", inline: "nearest" });
				const control = target.matches("button, summary")
					? target
					: target.querySelector<HTMLElement>('[role="checkbox"]');
				if (!(document.activeElement instanceof HTMLInputElement)) {
					control?.focus({ preventScroll: true });
				}
			}
			previous.current = target;
			if (!complete) focusedAdvance.current = false;
			else if (!focusedAdvance.current) {
				const advance = card.querySelector<HTMLElement>("[data-guide-advance]");
				if (advance) {
					focusedAdvance.current = true;
					focusFrame = requestAnimationFrame(() =>
						advance.focus({ preventScroll: true }),
					);
				}
			}
			const viewWidth = document.documentElement.clientWidth;
			const viewHeight = window.innerHeight;
			const viewport = {
				left: 0,
				top: 0,
				right: viewWidth,
				bottom: viewHeight,
			};
			const hole = target ? clip(target, viewport) : null;
			const { width, height } = card.getBoundingClientRect();
			const position = place(hole, width, height, viewWidth, viewHeight);
			const next = { ...position, hole, cue: target?.dataset.guideCue };
			setFrame((current) => (equal(current, next) ? current : next));
		};
		const schedule = () => {
			cancelAnimationFrame(animation);
			animation = requestAnimationFrame(measure);
		};
		const resize = new ResizeObserver(schedule);
		const mutations = new MutationObserver(schedule);
		resize.observe(card);
		resize.observe(editor);
		mutations.observe(document.body, {
			childList: true,
			subtree: true,
			attributes: true,
			attributeFilter: [
				"data-guide-highlight",
				"data-guide-cue",
				"data-guide-options",
				"data-open",
				"open",
				"hidden",
			],
		});
		window.addEventListener("resize", schedule);
		window.addEventListener("scroll", schedule, true);
		window.visualViewport?.addEventListener("resize", schedule);
		measure();
		return () => {
			cancelAnimationFrame(animation);
			cancelAnimationFrame(focusFrame);
			resize.disconnect();
			mutations.disconnect();
			window.removeEventListener("resize", schedule);
			window.removeEventListener("scroll", schedule, true);
			window.visualViewport?.removeEventListener("resize", schedule);
		};
	}, [root, complete]);

	const hole = frame?.hole;
	return (
		<>
			{frame &&
				(hole ? (
					<div
						className="studio-guide-spotlight"
						aria-hidden="true"
						style={{
							left: hole.left,
							top: hole.top,
							width: hole.right - hole.left,
							height: hole.bottom - hole.top,
						}}
					/>
				) : (
					<div className="studio-guide-shade" aria-hidden="true" />
				))}
			<div
				ref={panel}
				className="studio-guide-floating"
				style={
					frame
						? { left: frame.left, top: frame.top }
						: { visibility: "hidden" }
				}
			>
				{children(frame?.cue)}
			</div>
		</>
	);
}

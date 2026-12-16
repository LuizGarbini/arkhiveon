// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { expectRoll, settleRoll, useRollInAir } from "./roll-reveal";

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

it("segura o número até o dado parar", () => {
	const { result } = renderHook(() => useRollInAir("a"));
	expect(result.current).toBe(false);
	act(() => expectRoll("a"));
	expect(result.current).toBe(true);
	act(() => settleRoll("a"));
	expect(result.current).toBe(false);
	act(() => expectRoll("a"));
	expect(result.current).toBe(false);
});

it("mostra o número se a bandeja travar", () => {
	const { result } = renderHook(() => useRollInAir("b"));
	act(() => expectRoll("b"));
	act(() => vi.advanceTimersByTime(20_000));
	expect(result.current).toBe(false);
});

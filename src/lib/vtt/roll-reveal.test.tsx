// @vitest-environment jsdom
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { afterRoll, expectRoll, settleRoll, useRollInAir } from "./roll-reveal";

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

it("avisa todos que esperam a mesma rolagem, só quando o dado para", () => {
	const first = vi.fn();
	const second = vi.fn();
	const { result } = renderHook(() => useRollInAir("c"));
	act(() => {
		afterRoll("c", first);
		afterRoll("c", second);
	});
	// O dado ainda não chegou a esta tela, mas o número já não pode aparecer.
	expect(result.current).toBe(true);
	act(() => expectRoll("c"));
	act(() => vi.advanceTimersByTime(5000));
	expect(first).not.toHaveBeenCalled();
	act(() => settleRoll("c"));
	expect(first).toHaveBeenCalledOnce();
	expect(second).toHaveBeenCalledOnce();
	expect(result.current).toBe(false);
});

it("sem animação, o número não fica preso", () => {
	const reveal = vi.fn();
	const { result } = renderHook(() => useRollInAir("d"));
	act(() => afterRoll("d", reveal));
	act(() => vi.advanceTimersByTime(1200));
	expect(reveal).toHaveBeenCalledOnce();
	expect(result.current).toBe(false);
});

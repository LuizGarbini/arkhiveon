import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { useTableConnection } from "./table-connection";

const table = useTableConnection.getState;
beforeEach(() => vi.useFakeTimers());
afterEach(() => {
	table().reset();
	vi.useRealTimers();
});

it("sem internet avisa na hora; tropeço curto do canal não avisa", () => {
	table().setLink("reconnecting");
	vi.advanceTimersByTime(2000);
	table().setLink("up");
	vi.advanceTimersByTime(10_000);
	expect(table()).toMatchObject({ lost: false, back: false });

	table().setLink("offline");
	expect(table().lost).toBe(true);
});

it("ao voltar conta que o movimento foi desfeito e some sozinho", () => {
	table().setLink("offline");
	table().markMoveUndone();
	expect(table()).toMatchObject({ lost: true, back: false });
	// O navegador volta primeiro; o canal ainda está entrando.
	table().setLink("up");
	vi.advanceTimersByTime(100);
	table().setLink("reconnecting");
	vi.advanceTimersByTime(5000);
	expect(table().lost).toBe(true);
	table().setLink("up");
	vi.advanceTimersByTime(700);
	expect(table()).toMatchObject({ lost: false, back: true, moveUndone: true });
	vi.advanceTimersByTime(7000);
	expect(table()).toMatchObject({ back: false, moveUndone: false });
});

it("falha de rede sem queda percebida também explica o movimento", () => {
	table().markMoveUndone();
	expect(table()).toMatchObject({ back: true, moveUndone: true });
});

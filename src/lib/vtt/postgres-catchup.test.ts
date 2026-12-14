import { afterEach, expect, it, vi } from "vitest";
import { postgresCatchup } from "./postgres-catchup";

const ready = { extension: "postgres_changes", status: "ok" };

afterEach(() => {
	vi.useRealTimers();
});

it("agrupa a inscrição e a confirmação do banco e volta a ler após a queda", () => {
	vi.useFakeTimers();
	const refresh = vi.fn();
	const channel = postgresCatchup(refresh);
	channel.status("SUBSCRIBED");
	channel.system({ extension: "presence", status: "ok" });
	expect(refresh).not.toHaveBeenCalled();
	channel.system(ready);
	channel.system(ready);
	vi.runAllTimers();
	expect(refresh).toHaveBeenCalledTimes(1);
	channel.status("CHANNEL_ERROR");
	channel.system(ready);
	channel.status("SUBSCRIBED");
	vi.runAllTimers();
	expect(refresh).toHaveBeenCalledTimes(2);
});

it("cobre servidor sem sinal, confirmação tardia e desmontagem", () => {
	vi.useFakeTimers();
	const refresh = vi.fn();
	const channel = postgresCatchup(refresh);
	channel.status("SUBSCRIBED");
	channel.status("SUBSCRIBED");
	vi.runAllTimers();
	expect(refresh).toHaveBeenCalledTimes(1);
	channel.system(ready);
	expect(refresh).toHaveBeenCalledTimes(2);
	channel.status("CLOSED");
	channel.status("SUBSCRIBED");
	channel.stop();
	channel.system(ready);
	vi.runAllTimers();
	expect(refresh).toHaveBeenCalledTimes(2);
});

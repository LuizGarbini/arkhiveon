// @vitest-environment jsdom
import {
	act,
	fireEvent,
	render,
	screen,
	waitFor,
} from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

vi.mock("@tanstack/react-router", () => ({ useNavigate: () => vi.fn() }));
vi.mock("./entity-links", () => ({ EntityLinkManager: () => null }));

import { sessionDefaults, useRPGStore } from "@/lib/store";
import type { Session } from "@/lib/store/types";
import { SessionEditButton } from "./session-form";

const base = {
	...sessionDefaults,
	id: "s1",
	createdAt: 1,
	title: "Cais",
	dmNotes: "",
} as Session;
const updateSession = vi.fn(async (_id: string, _data: Partial<Session>) => {});

function open(session: Session) {
	return (
		<SessionEditButton
			session={session}
			open
			onOpenChange={() => {}}
			trigger={null}
		/>
	);
}

beforeEach(() => {
	updateSession.mockClear();
	useRPGStore.setState({ updateSession });
});

async function save() {
	await act(async () => {
		fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
	});
	await waitFor(() => expect(updateSession).toHaveBeenCalled());
	return updateSession.mock.calls[0][1];
}

it("não devolve a nota antiga quando ela muda com a janela aberta", async () => {
	const { rerender } = render(open(base));
	rerender(open({ ...base, dmNotes: "Irene é a traidora" }));
	expect(await save()).not.toHaveProperty("dmNotes");
});

it("envia a nota editada aqui", async () => {
	render(
		<SessionEditButton
			session={base}
			open
			onOpenChange={() => {}}
			defaultTab="dm"
			trigger={null}
		/>,
	);
	const field = await waitFor(() => {
		const item = document.querySelector("textarea[name=dmNotes]");
		if (!item) throw new Error("sem campo");
		return item;
	});
	fireEvent.change(field, { target: { value: "O farol cai" } });
	expect(await save()).toMatchObject({ dmNotes: "O farol cai" });
});

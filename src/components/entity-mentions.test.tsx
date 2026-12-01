// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useForm } from "react-hook-form";
import { afterEach, expect, it, vi } from "vitest";
import { getInlineMentions } from "@/lib/inline-mentions";
import { MentionedText, MentionFormTextarea } from "./entity-mentions";

const catalog = vi.hoisted(() => ({
	current: [
		{
			kind: "character",
			id: "dandi-1",
			name: "Dandi Diavolo",
			path: "/sheets/dandi-1",
		},
	],
}));

vi.mock("@/lib/campaign-mentions", () => ({
	useMentionCatalog: () => catalog.current,
}));

afterEach(cleanup);

function Compose({ onSubmit }: { onSubmit: (data: { body: string }) => void }) {
	const { control, handleSubmit } = useForm({ defaultValues: { body: "" } });
	return (
		<form onSubmit={handleSubmit((values) => onSubmit(values))}>
			<MentionFormTextarea
				control={control}
				name="body"
				aria-label="Conteúdo"
			/>
			<button type="submit">Publicar</button>
		</form>
	);
}

it("confirms a partial match, submits a persistent link and displays a readable publication", async () => {
	const submit = vi.fn();
	const form = render(<Compose onSubmit={submit} />);
	const input = screen.getByRole<HTMLTextAreaElement>("textbox", {
		name: "Conteúdo",
	});
	fireEvent.change(input, {
		target: { value: "Carta para Dandi", selectionStart: 16, selectionEnd: 16 },
	});
	fireEvent.click(screen.getByRole("button", { name: /Dandi Diavolo/ }));
	expect(input.value).toBe("Carta para Dandi");
	fireEvent.click(screen.getByRole("button", { name: "Publicar" }));
	await vi.waitFor(() => expect(submit).toHaveBeenCalledTimes(1));
	const body = submit.mock.calls[0][0].body;
	expect(getInlineMentions(body)).toEqual([
		expect.objectContaining({ id: "dandi-1" }),
	]);
	form.unmount();

	const reading = render(
		<p>
			<MentionedText value={body} />
		</p>,
	);
	expect(screen.getByRole("link", { name: "Dandi" }).getAttribute("href")).toBe(
		"/sheets/dandi-1",
	);

	const previous = catalog.current;
	catalog.current = [];
	reading.rerender(
		<p>
			<MentionedText value={body} />
		</p>,
	);
	expect(screen.queryByRole("link")).toBeNull();
	expect(reading.container.textContent).toBe("Carta para Dandi");
	catalog.current = previous;
});

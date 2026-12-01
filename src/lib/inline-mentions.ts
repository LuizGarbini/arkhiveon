import type { EntityKind } from "./store/types";

export type MentionKind = EntityKind | "scene";

export type MentionTarget = {
	kind: MentionKind;
	id: string;
	name: string;
	path: string;
};

export type MentionQuery = {
	from: number;
	to: number;
	text: string;
	explicit: boolean;
};

type Mention = {
	kind: MentionKind;
	id: string;
	label: string;
	from: number;
	to: number;
	markup: string;
};

const marker =
	/\[\[(character|npc|session|item|location|lore|quest|partyLoot|customTemplate|faction|scene):([\w-]{1,128})\|([^\]\r\n]{1,160})\]\]/g;

export function getInlineMentions(source: string): Mention[] {
	let hiddenLength = 0;
	return Array.from(source.matchAll(marker), (match) => {
		const [markup, kind, id, label] = match;
		const from = match.index - hiddenLength;
		hiddenLength += markup.length - label.length;
		return {
			kind: kind as MentionKind,
			id,
			label,
			from,
			to: from + label.length,
			markup,
		};
	});
}

export function plainMentionText(source: string) {
	return source.replace(marker, "$3");
}

function restoreMentions(text: string, mentions: readonly Mention[]) {
	let result = text;
	for (const mention of [...mentions].reverse()) {
		result =
			result.slice(0, mention.from) + mention.markup + result.slice(mention.to);
	}
	return result;
}

export function removeInlineMention(source: string, from: number) {
	return restoreMentions(
		plainMentionText(source),
		getInlineMentions(source).filter((mention) => mention.from !== from),
	);
}

export function editInlineMentions(source: string, text: string) {
	const previous = plainMentionText(source);
	if (previous === text) return source;
	let start = 0;
	while (start < previous.length && previous[start] === text[start]) start++;
	let oldEnd = previous.length;
	let newEnd = text.length;
	while (
		oldEnd > start &&
		newEnd > start &&
		previous[oldEnd - 1] === text[newEnd - 1]
	) {
		oldEnd--;
		newEnd--;
	}
	const shift = newEnd - oldEnd;
	return restoreMentions(
		text,
		getInlineMentions(source).flatMap((mention) => {
			if (mention.to <= start) return [mention];
			if (mention.from >= oldEnd)
				return [
					{ ...mention, from: mention.from + shift, to: mention.to + shift },
				];
			return [];
		}),
	);
}

export function addInlineMention(
	source: string,
	query: MentionQuery,
	target: MentionTarget,
	customLabel?: string,
) {
	const text = plainMentionText(source);
	const label = (customLabel || (query.explicit ? target.name : query.text))
		.replace(/[\]\r\n]/g, " ")
		.trim()
		.slice(0, 160);
	const updated = text.slice(0, query.from) + label + text.slice(query.to);
	const mentions = getInlineMentions(
		editInlineMentions(source, updated),
	).filter(
		(mention) =>
			mention.to <= query.from || mention.from >= query.from + label.length,
	);
	return restoreMentions(
		updated,
		[
			...mentions,
			{
				kind: target.kind,
				id: target.id,
				label,
				from: query.from,
				to: query.from + label.length,
				markup: `[[${target.kind}:${target.id}|${label}]]`,
			},
		].sort((a, b) => a.from - b.from),
	);
}

export function findMentionQuery(
	text: string,
	caret: number,
): MentionQuery | null {
	const prefix = text.slice(0, caret);
	const explicit = prefix.match(/(?:^|[\s(])@([\p{L}\p{N}'’ -]{0,48})$/u);
	if (explicit) {
		return {
			from: caret - explicit[1].length - 1,
			to: caret,
			text: explicit[1],
			explicit: true,
		};
	}

	const word = prefix.match(/(?:^|[\s(])([\p{L}][\p{L}\p{N}'’-]{2,31})$/u);
	if (!word || /^[\p{L}\p{N}]/u.test(text.slice(caret))) return null;
	return {
		from: caret - word[1].length,
		to: caret,
		text: word[1],
		explicit: false,
	};
}

const normalized = (text: string) =>
	text
		.normalize("NFD")
		.replace(/\p{Diacritic}/gu, "")
		.toLowerCase()
		.trim();

export function searchMentions(
	catalog: readonly MentionTarget[],
	query: string,
	explicit = false,
) {
	const term = normalized(query);
	return catalog
		.map((target) => {
			const name = normalized(target.name);
			const rank =
				name === term
					? 0
					: name.startsWith(term)
						? 1
						: name.split(" ").some((word) => word.startsWith(term))
							? 2
							: explicit && name.includes(term)
								? 3
								: 4;
			return { target, rank };
		})
		.filter(({ rank }) => rank < 4)
		.sort(
			(a, b) =>
				a.rank - b.rank || a.target.name.localeCompare(b.target.name, "pt-BR"),
		)
		.slice(0, 6)
		.map(({ target }) => target);
}

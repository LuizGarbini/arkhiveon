/** A mesma composição na descoberta, na mesa de teste e ao reler no Diário. */
export function VTTLetter({
	title,
	body,
	id,
	heading = false,
}: {
	title: string;
	body: string;
	id?: string;
	heading?: boolean;
}) {
	return (
		<article
			id={id}
			aria-label={title}
			className="min-w-0 rounded-lg border border-border/70 bg-card bg-linear-to-b from-primary/5 to-transparent px-4 py-5 text-foreground [overflow-wrap:anywhere] sm:px-6 motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-top-1 motion-safe:duration-150"
		>
			{heading && (
				<h3 className="mb-3 font-display text-lg font-semibold leading-tight">
					{title}
				</h3>
			)}
			<p className="border-y border-double border-primary/25 py-4 text-[16px] leading-[1.75] whitespace-pre-wrap select-text first-letter:font-display first-letter:text-2xl first-letter:font-bold first-letter:leading-none">
				{body}
			</p>
		</article>
	);
}

/**
 * Описания хранятся в markdown с собственными тегами ({@item id, Название}, [indent]…[/indent]).
 * Для индекса и фрагментов в выдаче нужен голый текст. Та же функция есть во фронте (lib/seo/text.ts).
 */
export function stripMarkup(text?: string | null): string {
	if (!text) return '';
	return text
		.replace(/\\(.)/g, '$1')
		.replace(/\{@(?:randomTable|statblock|item-block)\s+[^}]*\}/g, ' ')
		.replace(/\{@[\w-]+\}/g, ' ')
		.replace(/\{@[\w-]+\s+([^}]*)\}/g, (_, inner: string) => {
			const args = inner.split(',');
			return (args.length > 1 ? args.slice(1).join(',') : args[0]).trim();
		})
		.replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
		.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
		// теги книги идут и с атрибутами: [inset id="…"], [img src="…" /], [table caption="…"]
		.replace(/\[\/?[a-z]+(?:[=\s][^\]]*)?\]/gi, ' ')
		.replace(/<[^>]+>/g, ' ')
		.replace(/^\s*\|.*$/gm, ' ')
		.replace(/^\s*#{1,6}\s+/gm, '')
		.replace(/^\s*(?:[-*+]|\d+\.|>)\s+/gm, '')
		.replace(/(\*\*|\*|~~|`|_)/g, '')
		.replace(/\s+/g, ' ')
		.trim();
}

import {isParagraphs, paragraphHeadings} from './book-paragraphs';

type Node = {type?: string; name?: string; id?: string; page?: number | null; entries?: unknown};

type Heading = {id: string; name: string; page?: number | null; level: number; kind?: string};

export function flattenHeadings(node: unknown, out: Heading[] = [], level = 0): Heading[] {
	if (Array.isArray(node)) {
		node.forEach((item) => flattenHeadings(item, out, level));
		return out;
	}
	if (!node || typeof node !== 'object') return out;

	const block = node as Node;
	if (block.name && (block.type === 'section' || block.type === 'entries') && block.id) {
		out.push({id: block.id, name: block.name, page: block.page, level});
	}
	// врезки в оглавление не идут, но ссылаться на них из текста можно
	if (block.name && block.type === 'inset' && block.id) {
		out.push({id: block.id, name: block.name, page: block.page, level, kind: 'inset'});
	}
	if (block.entries) flattenHeadings(block.entries, out, block.name ? level + 1 : level);
	return out;
}

export function chapterHeadings(content: unknown): Heading[] {
	if (isParagraphs(content)) return paragraphHeadings(content);
	const root = content as Node;
	return flattenHeadings(root && root.entries ? root.entries : content);
}

export function bookToc(headings: unknown, ids?: string[] | null): Heading[] {
	const list = Array.isArray(headings) ? (headings as Heading[]) : [];
	if (!ids) return list.filter((heading) => !heading.kind && heading.level <= 1);
	const chosen = new Set(ids);
	return list.filter((heading) => chosen.has(heading.id));
}

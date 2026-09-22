import {uniqueSlug} from './book-slug';

/**
 * Глава — плоский список параграфов: заголовок (необязательный) с текстом. Уровень заголовка
 * хранится явно; врезки, картинки и таблицы живут внутри текста тегами — см. `scripts/book/paragraphs.js`.
 */
export type BookParagraph = {
	id: string;
	/** 1 — заголовок верхнего уровня главы (h2 на странице); у параграфа без заголовка уровня нет */
	level?: number | null;
	title?: string | null;
	/** страница книги, на которой стоит заголовок */
	page?: number | null;
	text: string;
};

export type ParagraphContent = {paragraphs: BookParagraph[]};

export type ParagraphHeading = {id: string; name: string; page?: number | null; level: number; kind?: string};

export function isParagraphs(content: unknown): content is ParagraphContent {
	return Boolean(content) && typeof content === 'object' && Array.isArray((content as ParagraphContent).paragraphs);
}

const BLOCK_OPEN = /\[(inset|read|table|quote|indent|center|genericDescription)(?:\s[^\]]*)?\]/g;
const BLOCK_CLOSE = /\[\/(inset|read|table|quote|indent|center|genericDescription)\]/g;
const ANCHOR_OPEN = /^\[(inset|read|table)(\s[^\]]*)?\]\s*$/;
const HEADING_LINE = /^(#{1,6})\s+(.+)$/;
const ATTRIBUTE = /([a-zA-Z][\w-]*)\s*=\s*"([^"]*)"/g;
const IMAGE_TAG = /\[img\s[^\]]*\/\]/g;

export function attributes(text: string): Record<string, string> {
	const result: Record<string, string> = {};
	for (const found of text.matchAll(ATTRIBUTE)) result[found[1]] = found[2];
	return result;
}

/** насколько строка углубляет блоки: `[inset]` открывает, `[/inset]` закрывает */
function depthChange(line: string) {
	return (line.match(BLOCK_OPEN) || []).length - (line.match(BLOCK_CLOSE) || []).length;
}

/** все адреса главы: параграфы и якоря внутри текста — врезки, таблицы, картинки */
export function paragraphIds(content: ParagraphContent): Set<string> {
	const ids = new Set<string>();
	for (const paragraph of content.paragraphs) {
		ids.add(paragraph.id);
		for (const found of paragraph.text.matchAll(/\bid="([^"]+)"/g)) ids.add(found[1]);
	}
	return ids;
}

/**
 * Самый крупный заголовок главы. Уровни хранятся как в книге, а в оглавлении и на странице
 * считаются от него: глава из одних «Heading 2» не должна начинаться со ступеньки вниз.
 */
export function topLevel(content: ParagraphContent): number {
	const levels = content.paragraphs.filter((paragraph) => paragraph.title).map((paragraph) => paragraph.level || 1);
	return levels.length ? Math.min(...levels) : 1;
}

/**
 * Оглавление для чтения: заголовки параграфов, а под ними — врезки, блоки для чтения и таблицы
 * со своим якорем. Уровень считается от нуля, как и раньше у дерева: 0 — заголовок верхнего уровня.
 */
export function paragraphHeadings(content: ParagraphContent): ParagraphHeading[] {
	const out: ParagraphHeading[] = [];
	let page: number | null | undefined = null;
	let level = 0;
	const base = topLevel(content);
	for (const paragraph of content.paragraphs) {
		if (paragraph.title) {
			level = Math.max((paragraph.level || 1) - base, 0);
			page = paragraph.page ?? page;
			out.push({id: paragraph.id, name: paragraph.title, page: paragraph.page ?? page, level});
		}
		const lines = paragraph.text.split('\n');
		lines.forEach((line, index) => {
			const open = line.match(ANCHOR_OPEN);
			if (!open) return;
			const attrs = attributes(open[2] || '');
			if (!attrs.id) return;
			const kind = open[1];
			const heading = kind === 'table' ? null : (lines[index + 1] || '').match(HEADING_LINE);
			const name = kind === 'table' ? attrs.caption : heading ? heading[2].trim() : null;
			if (name) out.push({id: attrs.id, name, page, level: paragraph.title ? level + 1 : level, kind});
		});
	}
	return out;
}

/**
 * Параграф после правки: если в тексте появилась строка-заголовок `# …` — не внутри врезки
 * или таблицы, — с неё начинается новый параграф. Число решёток — уровень нового заголовка.
 */
export function splitParagraph(paragraph: BookParagraph, taken: Set<string>): BookParagraph[] {
	const parts: Array<BookParagraph & {lines: string[]}> = [{...paragraph, lines: []}];
	let depth = 0;
	for (const line of paragraph.text.split('\n')) {
		const heading = depth === 0 ? line.match(HEADING_LINE) : null;
		if (heading) {
			const title = heading[2].trim();
			const id = uniqueSlug(title, taken, 'paragraf');
			taken.add(id);
			parts.push({id, level: heading[1].length, title, text: '', lines: []});
		} else {
			parts[parts.length - 1].lines.push(line);
		}
		depth = Math.max(depth + depthChange(line), 0);
	}
	return parts
		.map(({lines, ...part}) => ({...part, text: lines.join('\n').trim()}))
		.filter((part, index) => index > 0 || part.title || part.text);
}

export function imageTags(text: string): string[] {
	return text.match(IMAGE_TAG) || [];
}

/** найти картинку по её id во всей главе: в каком параграфе и в какой строке */
export function findImage(content: ParagraphContent, id: string) {
	for (const [paragraphIndex, paragraph] of content.paragraphs.entries()) {
		const lines = paragraph.text.split('\n');
		const line = lines.findIndex((text) => imageTags(text).some((tag) => attributes(tag).id === id));
		if (line >= 0) return {paragraphIndex, line, lines};
	}
	return null;
}

export type ImageValues = {src?: string | null; author?: string | null; caption?: string | null; side?: string | null};

function quote(value: string) {
	return String(value).replace(/"/g, '″').replace(/\r?\n+/g, ' ').trim();
}

/** тег картинки из атрибутов: порядок постоянный, пустые атрибуты не пишутся */
export function imageTag(attrs: Record<string, string | null | undefined>): string {
	const order = ['id', 'src', 'width', 'height', 'author', 'caption', 'side'];
	const keys = [...order, ...Object.keys(attrs).filter((key) => !order.includes(key))];
	const parts = keys.filter((key) => attrs[key]).map((key) => `${key}="${quote(attrs[key] as string)}"`);
	return `[img ${parts.join(' ')} /]`;
}

/** подпись, автор, файл и сторона обтекания картинки: сама она остаётся на месте */
export function updateImage(content: ParagraphContent, id: string, values: ImageValues): ParagraphContent {
	const found = findImage(content, id);
	if (!found) throw new Error(`Картинки «${id}» в главе нет: похоже, её успели удалить`);
	const paragraphs = [...content.paragraphs];
	const paragraph = paragraphs[found.paragraphIndex];
	const lines = [...found.lines];
	lines[found.line] = lines[found.line].replace(IMAGE_TAG, (tag) => {
		const attrs = attributes(tag);
		if (attrs.id !== id) return tag;
		const next: Record<string, string | null | undefined> = {...attrs};
		if (values.src !== undefined) next.src = values.src || attrs.src;
		if (values.author !== undefined) next.author = values.author;
		if (values.caption !== undefined) next.caption = values.caption;
		if (values.side !== undefined) next.side = values.side === 'left' || values.side === 'right' ? values.side : null;
		return imageTag(next);
	});
	paragraphs[found.paragraphIndex] = {...paragraph, text: lines.join('\n')};
	return {...content, paragraphs};
}

/**
 * Перенос картинки мышью: строка с её тегом вынимается из своего параграфа и встаёт в нужный
 * перед строкой `line` (или в конец, если строк меньше).
 */
export function moveImage(content: ParagraphContent, id: string, targetId: string, line: number): ParagraphContent {
	const found = findImage(content, id);
	if (!found) throw new Error(`Картинки «${id}» в главе нет: похоже, её успели удалить`);
	const paragraphs = content.paragraphs.map((paragraph) => ({...paragraph}));
	const targetIndex = paragraphs.findIndex((paragraph) => paragraph.id === targetId);
	if (targetIndex < 0) throw new Error(`Параграфа «${targetId}» в главе нет`);

	const sourceLines = [...found.lines];
	const [tagLine] = sourceLines.splice(found.line, 1);
	paragraphs[found.paragraphIndex].text = sourceLines.join('\n');

	const targetLines = paragraphs[targetIndex].text ? paragraphs[targetIndex].text.split('\n') : [];
	// в том же параграфе строки ниже картинки сдвинулись на одну вверх
	const shift = targetIndex === found.paragraphIndex && line > found.line ? 1 : 0;
	const at = Math.min(Math.max(line - shift, 0), targetLines.length);
	targetLines.splice(at, 0, tagLine);
	paragraphs[targetIndex].text = targetLines.join('\n');
	return {...content, paragraphs};
}

/** предупреждения к правке: не блокируют сохранение, но спрашивать о них стоит */
export function removedTags(before: string, after: string): string[] {
	const ids = (text: string) =>
		[...text.matchAll(/\[(img|inset|read|table)\s[^\]]*\bid="([^"]+)"/g)].map((found) => `${found[1]}:${found[2]}`);
	const kept = new Set(ids(after));
	return ids(before).filter((id) => !kept.has(id));
}

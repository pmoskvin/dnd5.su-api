import {BookEntry, BookNode} from './book-tree';
import {uniqueSlug} from './book-slug';

export type BookBlockForm = {kind: string; name: string; text: string; href: string; side: string; portrait: boolean};

const PARAGRAPH_SEPARATOR = /\n{2,}/;

function isNode(entry: BookEntry): entry is BookNode {
	return typeof entry === 'object' && entry !== null;
}

function paragraphs(text: string) {
	return text
		.split(PARAGRAPH_SEPARATOR)
		.map((item) => item.trim())
		.filter(Boolean);
}

export function blockAt(content: BookNode, path: number[]): BookEntry | undefined {
	let entry: BookEntry | undefined = content;
	for (const index of path) {
		if (!entry || !isNode(entry)) return undefined;
		entry = (entry.entries || [])[index];
	}
	return entry;
}

function replaceAt(content: BookNode, path: number[], entry: BookEntry): BookNode {
	const [index, ...rest] = path;
	const entries = [...(content.entries || [])];
	entries[index] = rest.length ? replaceAt(entries[index] as BookNode, rest, entry) : entry;
	return {...content, entries};
}

function entriesAt(content: BookNode, path: number[]): BookEntry[] {
	let node: BookNode = content;
	for (const index of path) node = (node.entries || [])[index] as BookNode;
	return node.entries || [];
}

function replaceEntries(content: BookNode, path: number[], entries: BookEntry[]): BookNode {
	if (!path.length) return {...content, entries};
	const [index, ...rest] = path;
	const next = [...(content.entries || [])];
	next[index] = replaceEntries(next[index] as BookNode, rest, entries);
	return {...content, entries: next};
}

/** что показывать в форме правки: у каждого вида блока свои поля */
export function readBlock(content: BookNode, path: number[]): BookBlockForm {
	const entry = blockAt(content, path);
	if (entry === undefined) throw new Error('Блока по такому пути нет');
	return readEntry(entry);
}

function readEntry(entry: BookEntry): BookBlockForm {
	const empty = {href: '', side: '', portrait: false};
	if (typeof entry === 'string') return {kind: 'text', name: '', text: entry, ...empty};

	switch (entry.type) {
		case 'image': {
			const width = Number(entry.width) || 0;
			const height = Number(entry.height) || 0;
			return {
				kind: 'image',
				name: String(entry.title || ''),
				text: String(entry.credit || ''),
				href: String((entry.href as {path?: string} | undefined)?.path || ''),
				side: String(entry.side || ''),
				portrait: Boolean(width && height && height > width),
			};
		}
		case 'table':
			// таблица хранится готовой разметкой: разбирать и собирать обратно нечего
			return {kind: 'table', name: String(entry.name || ''), text: String(entry.entry || ''), ...empty};
		case 'list':
			return {kind: 'list', name: '', text: ((entry.items as string[]) || []).join('\n\n'), ...empty};
		default:
			return {
				kind: String(entry.type || 'block'),
				name: String(entry.name || ''),
				text: sectionText(entry),
				...empty,
			};
	}
}

const BLOCK_NAMES: Record<string, string> = {
	image: 'Картинка',
	gallery: 'Галерея',
	insetReadaloud: 'Чтение вслух',
	inset: 'Врезка',
	table: 'Таблица',
	list: 'Список',
	section: 'Раздел',
	entries: 'Раздел',
};

const MARKER = /^\{@block ([^,}]+)(?:,[^}]*)?\}$/;

const BB_OPEN = /\[(indent|inset|center|genericDescription)\]/g;
const BB_CLOSE = /\[\/(indent|inset|center|genericDescription)\]/g;

/**
 * Редактор разделяет абзацы одним переводом строки, а наш текст — двумя, поэтому текст раздела
 * разбирается по строкам. Вместе держатся только куски в квадратных скобках: `[indent]…[/indent]`.
 */
function sectionPieces(text: string) {
	const pieces: string[] = [];
	let buffer: string[] = [];
	let depth = 0;

	const flush = () => {
		const piece = buffer.join('\n').trim();
		if (piece) pieces.push(piece);
		buffer = [];
	};

	for (const line of text.split('\n')) {
		const trimmed = line.trim();
		if (depth === 0 && MARKER.test(trimmed)) {
			flush();
			pieces.push(trimmed);
			continue;
		}
		buffer.push(line);
		depth += (line.match(BB_OPEN) || []).length - (line.match(BB_CLOSE) || []).length;
		if (depth <= 0) {
			depth = 0;
			flush();
		}
	}

	flush();
	return pieces;
}

/** блок отмечен своим адресом: он не меняется, даже если блок переехал или его переименовали */
function blockKey(entry: BookNode, index: number) {
	return String(entry.id || `#${index + 1}`);
}

/** по-русски: «Раздел — У1. Крайний западный дом» — так блок называется и в плашке, и в ошибке */
function blockName(entry: BookNode) {
	const kind = BLOCK_NAMES[String(entry.type)] || 'Блок';
	const name = entry.name || entry.title || entry.caption;
	return `${kind}${name ? ` — ${String(name).slice(0, 60)}` : ''}`;
}

function marker(entry: BookNode, index: number) {
	return `{@block ${blockKey(entry, index)}, ${blockName(entry)}}`;
}

/** текст раздела вперемешку с метками блоков: по меткам видно, где стоят врезки и картинки */
function sectionText(node: BookNode) {
	let index = -1;
	return (node.entries || [])
		.map((entry) => {
			if (typeof entry === 'string') return entry;
			index += 1;
			return marker(entry, index);
		})
		.join('\n\n');
}

/**
 * Абзацы и метки блоков разбираются обратно в дерево. Каждый блок должен остаться в тексте
 * своей меткой: потерянная метка — это потерянная картинка или врезка, поэтому такой текст
 * не сохраняется, а правка возвращается с понятной ошибкой.
 */
function withParagraphs(node: BookNode, name: string, text: string): BookNode {
	const blocks = (node.entries || []).filter((entry): entry is BookNode => typeof entry !== 'string');
	const byKey = new Map<string, BookNode>();
	blocks.forEach((block, index) => byKey.set(blockKey(block, index), block));
	const used = new Set<string>();

	const entries: BookEntry[] = [];
	for (const piece of sectionPieces(text)) {
		const found = piece.match(MARKER);
		if (!found) {
			entries.push(piece);
			continue;
		}
		const key = found[1].trim();
		const block = byKey.get(key);
		if (!block) throw new Error(`Метка блока «${key}» ни на что не указывает: такого блока в разделе нет`);
		if (used.has(key)) throw new Error(`Метка блока «${key}» стоит в тексте дважды`);
		used.add(key);
		entries.push(block);
	}

	const lost = [...byKey].filter(([key]) => !used.has(key)).map(([, block]) => blockName(block));
	if (lost.length) {
		throw new Error(`В тексте не хватает блоков: ${lost.join(', ')}. Верните их плашки на место — иначе блок потеряется`);
	}

	const next: BookNode = {...node, entries};
	// пустой заголовок — это не «оставить как было»: название убирают, когда оно не нужно
	if (name.trim()) next.name = name.trim();
	else delete next.name;
	return next;
}

/** сторона вытянутой картинки: слева или справа от текста она стоит */
export function setImageSide(content: BookNode, path: number[], side?: string | null): BookNode {
	const entry = blockAt(content, path);
	if (!entry || typeof entry === 'string' || entry.type !== 'image') throw new Error('По этому пути не картинка');
	const next = {...entry};
	if (side === 'left' || side === 'right') next.side = side;
	else delete next.side;
	return replaceAt(content, path, next);
}

export type BlockValues = {name: string; text: string; href?: string | null; side?: string | null};

function writeEntry(entry: BookEntry, values: BlockValues): BookEntry {
	if (typeof entry === 'string') return values.text.trim();

	switch (entry.type) {
		case 'image': {
			const image: BookNode = {...entry, title: values.name, credit: values.text};
			if (values.href) image.href = {...(entry.href as object), path: values.href};
			if (values.side === 'left' || values.side === 'right') image.side = values.side;
			else delete image.side;
			return image;
		}
		case 'table': {
			const table: BookNode = {...entry, entry: values.text.trim()};
			if (values.name) table.name = values.name;
			else delete table.name;
			return table;
		}
		case 'list':
			return {...entry, items: paragraphs(values.text)};
		default:
			return withParagraphs(entry, values.name, values.text);
	}
}

/** раздел держится на заголовке: без него раздела нет, а врезка и картинка без названия живут дальше */
const HEADING_KINDS = new Set(['section', 'entries']);

/**
 * Заголовок убрали — значит, раздела больше нет: его содержимое встаёт на его место у соседей,
 * а вложенные разделы поднимаются на уровень выше. У самой главы заголовок убрать нельзя.
 */
function unwrapBlock(content: BookNode, path: number[], node: BookNode): BookNode {
	if (!path.length) throw new Error('У главы заголовок убрать нельзя: он берётся из её названия');
	const parentPath = path.slice(0, -1);
	const index = path[path.length - 1];
	const entries = [...entriesAt(content, parentPath)];
	entries.splice(index, 1, ...(node.entries || []));
	return replaceEntries(content, parentPath, entries);
}

export function writeBlock(content: BookNode, path: number[], values: BlockValues, kind?: string | null): BookNode {
	const entry = blockAt(content, path);
	if (entry === undefined) throw new Error('Блока по такому пути нет');
	const target = kind && kind !== readEntry(entry).kind ? convertEntry(entry, kind, content, values.name) : entry;
	const written = writeEntry(target, values);
	if (isNode(written) && HEADING_KINDS.has(String(written.type)) && !written.name) {
		return unwrapBlock(content, path, written);
	}
	return replaceAt(content, path, written);
}

const KINDS = new Set(['text', 'section', 'entries', 'inset', 'insetReadaloud', 'table', 'list', 'image']);

function takenIds(node: BookEntry, ids = new Set<string>()) {
	if (typeof node === 'string' || !node) return ids;
	if (typeof node.id === 'string') ids.add(node.id);
	(node.entries || []).forEach((entry) => takenIds(entry, ids));
	return ids;
}

/** новый блок без своего id адресовать нечем, поэтому id получает каждый: за основу берётся название */
function identify(node: BookNode, content: BookNode, title?: string): BookNode {
	if (typeof node.id === 'string') return node;
	return {...node, id: uniqueSlug(title || BLOCK_NAMES[String(node.type)] || '', takenIds(content))};
}

/** блок другого вида: текст переносится, вложенные блоки — только туда, где им есть место */
function convertEntry(entry: BookEntry, kind: string, content: BookNode, name?: string): BookEntry {
	if (!KINDS.has(kind)) throw new Error(`Неизвестный вид блока: ${kind}`);
	const form = readEntry(entry);
	const nested = typeof entry === 'string' ? [] : (entry.entries || []).filter((item) => typeof item !== 'string');
	const text = typeof entry === 'string' ? entry : (entry.entries || []).filter((item): item is string => typeof item === 'string').join('\n\n');

	const flat = (name: string) => {
		if (nested.length) throw new Error(`В блоке есть вложенные блоки — ${name} он стать не может`);
	};

	switch (kind) {
		case 'text':
			flat('абзацем');
			return text.trim();
		case 'image':
			return identify(
				{type: 'image', href: {type: 'internal', path: form.href}, title: form.name || undefined},
				content,
				name || form.name,
			);
		case 'table':
			flat('таблицей');
			return identify({type: 'table', name: form.name || undefined, entry: text.trim()}, content, name || form.name);
		case 'list':
			flat('списком');
			return identify({type: 'list', items: paragraphs(text)}, content, name || form.name);
		default: {
			const node: BookNode = {type: kind, entries: [...paragraphs(text), ...nested]};
			const title = name || form.name;
			if (title) node.name = title;
			if (typeof entry !== 'string' && entry.page) node.page = entry.page;
			if (typeof entry !== 'string' && typeof entry.id === 'string') node.id = entry.id;
			return identify(node, content, title);
		}
	}
}

/** новый блок встаёт сразу за тем, рядом с которым его добавили */
export function createBlock(
	content: BookNode,
	path: number[],
	kind: string,
	values: BlockValues,
	inside?: boolean | null,
): {content: BookNode; path: number[]} {
	const created = writeEntry(convertEntry('', kind, content, values.name), values);

	// в конец раздела: так блок добавляют со страницы книги, кнопкой у заголовка
	if (inside) {
		const entries = [...entriesAt(content, path), created];
		return {content: replaceEntries(content, path, entries), path: [...path, entries.length - 1]};
	}

	if (!path.length) throw new Error('Некуда добавлять блок');
	const parentPath = path.slice(0, -1);
	const index = path[path.length - 1];
	const entries = [...entriesAt(content, parentPath)];

	entries.splice(index + 1, 0, created);
	return {content: replaceEntries(content, parentPath, entries), path: [...parentPath, index + 1]};
}

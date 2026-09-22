export type BookNode = {
	type?: string;
	name?: string;
	id?: string;
	page?: number | null;
	entries?: BookEntry[];
	[key: string]: unknown;
};

export type BookEntry = string | BookNode;

const PARAGRAPH_SEPARATOR = /\n{2,}/;

function isNode(entry: BookEntry): entry is BookNode {
	return typeof entry === 'object' && entry !== null;
}




/**
 * Адрес блока — его id: он не зависит от места и переживает правку соседей. У абзаца своего id нет,
 * поэтому он адресуется номером внутри блока, в котором лежит: `ruiny-tandertri/3`, у корня главы — `/3`.
 */
export function blockPath(content: BookNode, address: string): number[] {
	const slash = address.lastIndexOf('/');
	if (slash === -1) {
		const path = findId(content, address, []);
		if (!path) throw new Error(`Блока «${address}» в главе нет: похоже, его успели удалить или перенести`);
		return path;
	}

	const parent = address.slice(0, slash);
	const index = Number(address.slice(slash + 1));
	const parentPath = parent ? findId(content, parent, []) : [];
	if (!parentPath) throw new Error(`Блока «${parent}» в главе нет: похоже, его успели удалить или перенести`);
	if (!Number.isInteger(index) || index < 0) throw new Error(`Непонятный адрес блока: ${address}`);
	return [...parentPath, index];
}

function findId(node: BookNode, id: string, path: number[]): number[] | null {
	const entries = node.entries || [];
	for (let index = 0; index < entries.length; index += 1) {
		const entry = entries[index];
		if (!isNode(entry)) continue;
		if (entry.id === id) return [...path, index];
		const found = findId(entry, id, [...path, index]);
		if (found) return found;
	}
	return null;
}

/** все адреса блоков главы: по ним видно, какой якорь пропал после правки */
export function blockIds(node: BookEntry, ids = new Set<string>()): Set<string> {
	if (!isNode(node)) return ids;
	if (typeof node.id === 'string') ids.add(node.id);
	(node.entries || []).forEach((entry) => blockIds(entry, ids));
	return ids;
}

/** обратный перевод: по нему страница узнаёт, куда уехал блок после переноса или добавления */
export function blockAddress(content: BookNode, path: number[]): string {
	const parentPath = path.slice(0, -1);
	const entry = entriesAt(content, parentPath)[path[path.length - 1]];
	if (isNode(entry) && typeof entry.id === 'string') return entry.id;

	let parent: BookNode = content;
	for (const index of parentPath) parent = (parent.entries || [])[index] as BookNode;
	return `${typeof parent.id === 'string' ? parent.id : ''}/${path[path.length - 1]}`;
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

function inside(target: number[], source: number[]) {
	return target.length >= source.length && source.every((index, position) => index === target[position]);
}

/** после изъятия блока соседи ниже него сдвигаются на один — с ними едет и место назначения */
function shifted(target: number[], source: number[]) {
	const last = source.length - 1;
	const sameParent = source.slice(0, last).every((index, position) => index === target[position]);
	if (!sameParent || target.length <= last || target[last] <= source[last]) return target;
	const next = [...target];
	next[last] -= 1;
	return next;
}

/** перенос мышью: блок вынимается со своего места и встаёт туда, куда его положили */
export function relocateBlock(
	content: BookNode,
	source: number[],
	target: number[],
): {content: BookNode; path: number[]} {
	if (!source.length || !target.length) throw new Error('Некуда переносить блок');
	if (inside(target, source)) throw new Error('Блок нельзя перенести внутрь самого себя');

	const parentPath = source.slice(0, -1);
	const parent = entriesAt(content, parentPath);
	const moved = parent[source[source.length - 1]];
	if (moved === undefined) throw new Error('Блока по такому пути нет');

	const without = replaceEntries(content, parentPath, parent.filter((_, position) => position !== source[source.length - 1]));
	const place = shifted(target, source);
	const placePath = place.slice(0, -1);
	const entries = [...entriesAt(without, placePath)];
	const index = Math.min(Math.max(place[place.length - 1], 0), entries.length);
	entries.splice(index, 0, moved);
	return {content: replaceEntries(without, placePath, entries), path: [...placePath, index]};
}

/** блок убирается вместе со всем, что в нём лежит: страница перед этим спрашивает подтверждение */
export function removeBlock(content: BookNode, path: number[]): BookNode {
	if (!path.length) throw new Error('Нечего удалять');
	const parentPath = path.slice(0, -1);
	const index = path[path.length - 1];
	const parent = entriesAt(content, parentPath);
	if (parent[index] === undefined) throw new Error('Блока по такому пути нет');
	return replaceEntries(content, parentPath, parent.filter((_, position) => position !== index));
}

/** внутрь раздела блок заходит, а во врезку или чтение вслух — нет: там ему не место */
function isSection(entry: BookEntry): entry is BookNode {
	return isNode(entry) && (entry.type === 'section' || entry.type === 'entries') && Array.isArray(entry.entries);
}

/**
 * Блок переезжает на соседнее место в порядке чтения: если рядом раздел — уходит внутрь него,
 * если блок стоит с краю — поднимается на уровень выше.
 */
export function moveBlock(
	content: BookNode,
	path: number[],
	direction: -1 | 1,
): {content: BookNode; path: number[]} {
	const parentPath = path.slice(0, -1);
	const index = path[path.length - 1];
	const parent = entriesAt(content, parentPath);
	if (index === undefined || parent[index] === undefined) throw new Error('Блока по такому пути нет');

	const moved = parent[index];
	const rest = parent.filter((_, position) => position !== index);
	const neighbour = parent[index + direction];

	if (isSection(neighbour)) {
		const target = direction === -1 ? index - 1 : index;
		const inner = [...(neighbour.entries || [])];
		inner.splice(direction === -1 ? inner.length : 0, 0, moved);
		const next = [...rest];
		next[target] = {...neighbour, entries: inner};
		return {
			content: replaceEntries(content, parentPath, next),
			path: [...parentPath, target, direction === -1 ? inner.length - 1 : 0],
		};
	}

	if (neighbour !== undefined) {
		const next = [...rest];
		next.splice(index + direction, 0, moved);
		return {content: replaceEntries(content, parentPath, next), path: [...parentPath, index + direction]};
	}

	if (!parentPath.length) return {content, path};

	const outerPath = parentPath.slice(0, -1);
	const parentIndex = parentPath[parentPath.length - 1];
	const withoutMoved = replaceEntries(content, parentPath, rest);
	const outer = [...entriesAt(withoutMoved, outerPath)];
	const target = direction === -1 ? parentIndex : parentIndex + 1;
	outer.splice(target, 0, moved);
	return {content: replaceEntries(withoutMoved, outerPath, outer), path: [...outerPath, target]};
}

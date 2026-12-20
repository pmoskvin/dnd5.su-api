const DMG2014 = 'dmg2014-';
const BOOKS_2024 = new Set(['XPHB', 'XDMG', 'XMM', 'FRAiF', 'FRHoF', 'EFA', 'RHW', 'AU', 'DDBD']);
const INSPIRATION_GROUPS = [
	'world',
	'campaign',
	'adventure',
	'villain',
	'npc',
	'encounter',
	'settlement',
	'dungeon',
	'wilderness',
];
const TREASURE_GROUPS_2014 = ['individual', 'hoard', 'gemstones', 'art-objects', 'magic-items'];

export type RandomTableListItem = {
	id: string;
	group: string;
	source?: Array<{book: string}> | null;
	params?: {theme?: string | null} | null;
};

export type RandomTableFilter = {
	groups?: string[];
	excludeGroups?: string[];
	idPrefixes?: string[];
	edition?: string;
	themes?: string[];
};

const is2014 = (table: RandomTableListItem) => table.id.startsWith(DMG2014);

const tableEdition = (table: RandomTableListItem) => {
	const book = table.source?.[0]?.book;
	return book ? (BOOKS_2024.has(book) ? '2024' : '2014') : null;
};

const ofTreasureEdition = (table: RandomTableListItem, edition: string) =>
	edition === '2014' ? is2014(table) || table.group === 'gemstones' : !is2014(table);

const groupOrder = <T extends RandomTableListItem>(groups: string[], tables: T[]) => {
	const order = new Map(groups.map((group, index) => [group, index]));
	return tables
		.map((table, index) => ({table, index}))
		.sort(
			(a, b) =>
				(order.get(a.table.group) ?? groups.length) - (order.get(b.table.group) ?? groups.length) ||
				a.index - b.index,
		)
		.map(({table}) => table);
};

export function filterRandomTables<T extends RandomTableListItem>(
	tables: T[],
	category: string,
	filters?: RandomTableFilter | null,
): T[] {
	let result = tables;

	if (filters?.groups?.length) {
		result = result.filter((table) => filters.groups!.includes(table.group));
	}
	if (filters?.excludeGroups?.length) {
		result = result.filter((table) => !filters.excludeGroups!.includes(table.group));
	}
	if (filters?.idPrefixes?.length) {
		result = result.filter((table) => filters.idPrefixes!.some((prefix) => table.id.startsWith(prefix)));
	}
	if (filters?.edition) {
		if (category === 'treasure') {
			result = result.filter((table) => ofTreasureEdition(table, filters.edition!));
		} else {
			result = result.filter((table) => tableEdition(table) === filters.edition);
		}
	}
	if (filters?.themes?.length && filters.edition !== '2014') {
		result = result.filter((table) => filters.themes!.includes(table.params?.theme || ''));
	}

	if (category === 'inspiration') result = groupOrder(INSPIRATION_GROUPS, result);
	if (category === 'treasure' && filters?.edition === '2014') result = groupOrder(TREASURE_GROUPS_2014, result);

	return result;
}

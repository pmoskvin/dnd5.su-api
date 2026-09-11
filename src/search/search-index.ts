import MiniSearch, {SearchResult} from 'minisearch';
import {Service} from 'typedi';
import {AppDataSource} from '../data-source';
import {loadSearchDocuments, SearchDoc} from './documents';
import {normalizePhrase, normalizeTerm, tokenize, WORD} from './text';
import {SearchGroup, SearchHit, SearchSection} from './search-types';

const FIELDS: Array<keyof SearchDoc> = ['title', 'alternativeTitles', 'originalTitle', 'extra', 'description', 'traits'];
const STORE_FIELDS: Array<keyof SearchDoc> = [
	'section',
	'entity',
	'id',
	'title',
	'originalTitle',
	'alternativeTitles',
	'subtitle',
	'description',
	'classId',
	'subClassId',
	'specieId',
	'featureType',
];
/** Название важнее всего, затем другие названия; длинные тексты только добирают */
const BOOST: Partial<Record<keyof SearchDoc, number>> = {
	title: 10,
	alternativeTitles: 8,
	originalTitle: 6,
	extra: 2,
	description: 1,
	traits: 0.4,
};

/** Таблицы, изменения в которых меняют индекс */
const TABLES = [
	'class',
	'sub_class',
	'feature',
	'specie',
	'origin',
	'feat',
	'spell',
	'item',
	'monster',
	'monster_trait',
	'monster_lair',
	'monster_group',
	'glossary_item',
];

/**
 * Данные меняются и из админки, и SQL-запросами прямо в базе, поэтому хуки TypeORM не годятся:
 * раз в 5 минут сверяем число строк и последний updatedAt и при расхождении пересобираем индекс целиком.
 */
const RESYNC_INTERVAL = 5 * 60 * 1000;

const SNIPPET_LENGTH = 160;
const SNIPPET_BEFORE = 50;
const MAX_QUERY_LENGTH = 100;

type Hit = SearchResult & Pick<SearchDoc, (typeof STORE_FIELDS)[number]>;

function createIndex(): MiniSearch<SearchDoc> {
	return new MiniSearch<SearchDoc>({
		idField: 'key',
		fields: FIELDS,
		storeFields: STORE_FIELDS,
		tokenize,
		processTerm: (term) => normalizeTerm(term),
		searchOptions: {
			boost: BOOST,
			// последнее слово пользователь ещё дописывает
			prefix: (_term, index, terms) => index === terms.length - 1,
			// опечатка: одна буква в основе от 4 букв («огенный» → основа «оген» ≈ «огнен»), две — от 8
			fuzzy: (term) => (term.length >= 8 ? 2 : term.length >= 4 ? 1 : false),
		},
	});
}

/** Слова текста, которые совпали с запросом (в исходном написании) */
function matchedWords(text: string, terms: Set<string>): string[] {
	return tokenize(text).filter((word) => {
		const term = normalizeTerm(word);
		return !!term && terms.has(term);
	});
}

/** Кусок описания вокруг первого совпадения; без совпадения — начало описания */
function snippet(text: string, terms: Set<string>): string | undefined {
	if (!text) return undefined;
	let start = 0;
	for (const match of text.matchAll(WORD)) {
		const term = normalizeTerm(match[0]);
		if (term && terms.has(term)) {
			start = Math.max(0, (match.index ?? 0) - SNIPPET_BEFORE);
			break;
		}
	}
	if (start > 0) {
		// начинаем с целого слова
		const space = text.indexOf(' ', start);
		start = space === -1 || space - start > 20 ? start : space + 1;
	}
	let end = Math.min(text.length, start + SNIPPET_LENGTH);
	if (end < text.length) {
		const space = text.lastIndexOf(' ', end);
		if (space > start + SNIPPET_LENGTH / 2) end = space;
	}
	return `${start > 0 ? '…' : ''}${text.slice(start, end).trim()}${end < text.length ? '…' : ''}`;
}

function toHit(result: Hit): SearchHit {
	const terms = new Set(result.terms);
	const inTitle = matchedWords(result.title, terms);
	const alternativeTitles = (result.alternativeTitles || '').split('\n').filter(Boolean);
	// нашлось не по основному названию — покажем альтернативное, по которому нашлось
	const alternativeTitle = inTitle.length
		? undefined
		: alternativeTitles.find((title) => matchedWords(title, terms).length > 0);
	const text = snippet(result.description, terms);
	const highlights = new Set([
		...inTitle,
		...matchedWords(result.originalTitle || '', terms),
		...(alternativeTitle ? matchedWords(alternativeTitle, terms) : []),
		...(text ? matchedWords(text, terms) : []),
	]);

	return {
		entity: result.entity,
		id: result.id,
		title: result.title,
		originalTitle: result.originalTitle || undefined,
		alternativeTitle,
		subtitle: result.subtitle || undefined,
		snippet: text,
		highlights: [...highlights],
		classId: result.classId || undefined,
		subClassId: result.subClassId || undefined,
		specieId: result.specieId || undefined,
		featureType: result.featureType || undefined,
	};
}

@Service()
export class SearchIndex {
	private index: MiniSearch<SearchDoc> | null = null;
	private signature = '';
	private building: Promise<void> | null = null;

	/** Строит индекс в фоне и запускает сверку с базой */
	start() {
		this.ready().catch((error) => console.error('Поиск: не удалось построить индекс', error));
		const timer = setInterval(() => {
			this.resync().catch((error) => console.error('Поиск: сверка с базой не удалась', error));
		}, RESYNC_INTERVAL);
		timer.unref();
	}

	async search(query: string, limit: number, section?: SearchSection | null): Promise<SearchGroup[]> {
		const text = query.trim().slice(0, MAX_QUERY_LENGTH);
		if (text.replace(/\s/g, '').length < 2) return [];
		const index = await this.ready();

		const filter = section ? (result: SearchResult) => result.section === section : undefined;
		// сначала записи со всеми словами запроса; если таких нет — с любым из слов
		let results = index.search(text, {combineWith: 'AND', filter}) as Hit[];
		if (!results.length) results = index.search(text, {combineWith: 'OR', filter}) as Hit[];

		// Название, в котором нашлись все слова запроса, поднимаем выше; если оно из них и состоит — ещё выше.
		// Считаем по совпавшим терминам, а не по строке: так работает и с опечаткой, и с недописанным словом
		const queryTerms = normalizePhrase(text).split(' ').filter(Boolean).length;
		for (const result of results) {
			const matched = new Set(result.terms);
			const titleTerms = normalizePhrase(result.title).split(' ').filter(Boolean);
			const covered = titleTerms.filter((term) => matched.has(term)).length;
			if (covered < queryTerms) continue;
			result.score *= covered === titleTerms.length ? 3 : 1.5;
		}
		results.sort((a, b) => b.score - a.score);

		// группы идут в порядке своего лучшего результата
		const groups = new Map<SearchSection, SearchGroup>();
		for (const result of results) {
			let group = groups.get(result.section);
			if (!group) {
				group = {section: result.section, total: 0, hits: []};
				groups.set(result.section, group);
			}
			group.total++;
			if (group.hits.length < limit) group.hits.push(toHit(result));
		}
		return [...groups.values()];
	}

	private async ready(): Promise<MiniSearch<SearchDoc>> {
		if (!this.index) {
			this.building ??= this.rebuild().finally(() => (this.building = null));
			await this.building;
		}
		return this.index!;
	}

	private async resync() {
		if (this.building) return;
		const signature = await this.readSignature();
		if (signature === this.signature) return;
		this.building = this.rebuild(signature).finally(() => (this.building = null));
		await this.building;
	}

	private async rebuild(knownSignature?: string) {
		const started = Date.now();
		const heapBefore = process.memoryUsage().heapUsed;
		const signature = knownSignature ?? (await this.readSignature());
		const docs = await loadSearchDocuments();
		const index = createIndex();
		index.addAll(docs);
		// старый индекс отвечает на запросы, пока строится новый
		this.index = index;
		this.signature = signature;
		const heap = Math.round((process.memoryUsage().heapUsed - heapBefore) / 1024 / 1024);
		console.log(`Поиск: проиндексировано ${docs.length} записей за ${Date.now() - started} мс (память ≈ +${heap} МБ)`);
	}

	/** Число строк и последнее изменение по каждой таблице */
	private async readSignature(): Promise<string> {
		const sql = TABLES.map((table) => `SELECT '${table}' t, COUNT(*) n, MAX(updatedAt) u FROM \`${table}\``).join(
			' UNION ALL ',
		);
		const rows: Array<{t: string; n: number; u: Date | string | null}> = await AppDataSource.query(sql);
		return rows.map((row) => `${row.t}:${row.n}:${row.u ? new Date(row.u).getTime() : 0}`).join('|');
	}
}

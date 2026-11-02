import MiniSearch, {SearchResult} from 'minisearch';
import {Service} from 'typedi';
import {AppDataSource} from '../data-source';
import {loadSearchDocuments, SearchDoc} from './documents';
import {normalizePhrase, normalizeTerm, onlyStopWords, tokenize, WORD} from './text';
import {SearchGroup, SearchHit, SearchResponse, SearchSection} from './search-types';
import {switchLayout} from './layout';

const FIELDS: Array<keyof SearchDoc> = [
	'title',
	'alternativeTitles',
	'originalTitle',
	'extra',
	'description',
	'traits',
];
const STORE_FIELDS: Array<keyof SearchDoc> = [
	'section',
	'entity',
	'id',
	'title',
	'originalTitle',
	'alternativeTitles',
	'subtitle',
	'description',
	'href',
	'classId',
	'subClassId',
	'specieId',
	'featureType',
	'bookId',
	'chapterId',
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
	'book',
	'book_chapter',
	'name_set',
	'wiki_article',
	'rule',
	'bastion',
	'supernatural_gift',
	'adventure_map',
];

/**
 * Данные меняются и из админки, и SQL-запросами прямо в базе, поэтому хуки TypeORM не годятся:
 * раз в 5 минут сверяем число строк и последний updatedAt и при расхождении пересобираем индекс целиком.
 */
const RESYNC_INTERVAL = 5 * 60 * 1000;

const TITLE_EXACT_BOOST = 10;
const TITLE_START_BOOST = 6;
const TITLE_WORDS_BOOST = 2;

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
			// недописанное слово — обычный случай при наборе, поэтому префикс почти не штрафуем
			weights: {fuzzy: 0.45, prefix: 0.8},
			// опечатка: одна буква в основе от 4 букв («огенный» → основа «оген» ≈ «огнен»), две — от 8
			fuzzy: (term) => (term.length >= 8 ? 2 : term.length >= 4 ? 1 : false),
		},
	});
}

/** Слова в том виде, как их видит пользователь: без регистра и с «ё» как «е», но без стемминга */
function plainWords(text: string): string[] {
	return tokenize(text.toLowerCase().replace(/ё/g, 'е'));
}

/**
 * Стеммер додумывает недописанное слово до другой формы («огне» → «огн», как у «огня»), поэтому
 * совпадение по буквам, которые человек видит, проверяем отдельно: название и есть запрос — сильнее всего,
 * название начинается с запроса — слабее, каждое слово запроса начинает какое-то слово названия — ещё слабее.
 */
function titleStartBoost(typed: string[], result: Hit): number {
	if (!typed.length) return 1;
	const titles = [result.title, result.originalTitle, ...(result.alternativeTitles || '').split('\n')];
	let boost = 1;
	for (const title of titles) {
		if (!title) continue;
		const words = plainWords(title);
		const startsWith = typed.every((word, index) =>
			index === typed.length - 1 ? words[index]?.startsWith(word) : words[index] === word,
		);
		if (startsWith && words.length === typed.length && words.at(-1) === typed.at(-1)) return TITLE_EXACT_BOOST;
		if (startsWith) boost = Math.max(boost, TITLE_START_BOOST);
		else if (typed.every((word) => words.some((titleWord) => titleWord.startsWith(word))))
			boost = Math.max(boost, TITLE_WORDS_BOOST);
	}
	return boost;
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
		href: result.href || undefined,
		classId: result.classId || undefined,
		subClassId: result.subClassId || undefined,
		specieId: result.specieId || undefined,
		featureType: result.featureType || undefined,
		bookId: result.bookId || undefined,
		chapterId: result.chapterId || undefined,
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

	/** Если по запросу ничего нет, пробует его же в другой раскладке и возвращает запрос, по которому нашлось */
	async search(
		query: string,
		limit: number,
		section?: SearchSection | null,
		prefer?: SearchSection | null,
	): Promise<SearchResponse> {
		const typed = query.trim().slice(0, MAX_QUERY_LENGTH);
		if (typed.replace(/\s/g, '').length < 2) return {query: typed, groups: []};
		const text = onlyStopWords(typed) ? typed.toUpperCase() : typed;
		const index = await this.ready();

		const groups = this.preferred(index, text, limit, section, prefer);
		if (groups.length) return {query: text, groups};

		const switched = switchLayout(text);
		const corrected = switched ? this.preferred(index, switched, limit, section, prefer) : [];
		return corrected.length ? {query: text, correctedQuery: switched!, groups: corrected} : {query: text, groups};
	}

	/** раздел, в котором сейчас пользователь, идёт первым, если в нём что-то нашлось */
	private preferred(
		index: MiniSearch<SearchDoc>,
		text: string,
		limit: number,
		section?: SearchSection | null,
		prefer?: SearchSection | null,
	): SearchGroup[] {
		const groups = this.find(index, text, limit, section);
		if (!prefer || section) return groups;
		const own = groups.find((group) => group.section === prefer) ?? this.find(index, text, limit, prefer)[0];
		return own ? [own, ...groups.filter((group) => group.section !== prefer)] : groups;
	}

	private find(
		index: MiniSearch<SearchDoc>,
		text: string,
		limit: number,
		section?: SearchSection | null,
	): SearchGroup[] {
		const filter = section ? (result: SearchResult) => result.section === section : undefined;
		// сокращение («ПО», «КБ») ищется целиком: иначе «ПО» тонет в словах, которые на «по» только начинаются
		const exact = /^[А-ЯЁ]{2,4}$/.test(text.trim()) ? {prefix: false, fuzzy: false} : {};
		// сначала записи со всеми словами запроса; если таких нет — с любым из слов
		let results = index.search(text, {combineWith: 'AND', filter, ...exact}) as Hit[];
		if (!results.length) results = index.search(text, {combineWith: 'OR', filter, ...exact}) as Hit[];

		// Название, в котором нашлись все слова запроса, поднимаем выше; если оно из них и состоит — ещё выше.
		// Считаем по совпавшим терминам, а не по строке: так работает и с опечаткой, и с недописанным словом
		const queryTerms = normalizePhrase(text).split(' ').filter(Boolean).length;
		const typed = plainWords(text);
		for (const result of results) {
			const matched = new Set(result.terms);
			const titleTerms = normalizePhrase(result.title).split(' ').filter(Boolean);
			const covered = titleTerms.filter((term) => matched.has(term)).length;
			if (covered >= queryTerms) result.score *= covered === titleTerms.length ? 3 : 1.5;
			result.score *= titleStartBoost(typed, result);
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
		console.log(
			`Поиск: проиндексировано ${docs.length} записей за ${Date.now() - started} мс (память ≈ +${heap} МБ)`,
		);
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

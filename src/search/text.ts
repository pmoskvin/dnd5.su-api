import {newStemmer} from 'snowball-stemmers';

const russian = newStemmer('russian');
const english = newStemmer('english');

/** Слово — подряд идущие буквы и цифры любого алфавита; дефис, апостроф и знаки препинания разделяют */
export const WORD = /[\p{L}\p{N}]+/gu;

/** Служебные слова есть почти в каждом тексте: при поиске «по И» они только мешают */
const STOP_WORDS = new Set([
	'и', 'в', 'во', 'на', 'с', 'со', 'к', 'ко', 'о', 'об', 'от', 'до', 'по', 'из', 'за', 'для', 'не', 'а', 'но', 'или',
	'что', 'как', 'это', 'его', 'ее', 'их', 'он', 'она', 'они', 'the', 'of', 'a', 'an', 'and', 'or', 'to', 'in', 'on',
]);

export function tokenize(text: string): string[] {
	return text.match(WORD) || [];
}

/**
 * Термин для индекса и запроса: без регистра, «ё» как «е», окончание отбрасывает стеммер
 * своего алфавита («огненного» → «огнен», «fireballs» → «firebal»). null — слово не индексируется.
 */
export function normalizeTerm(word: string): string | null {
	const lower = word.toLowerCase().replace(/ё/g, 'е');
	// сокращение из заглавных («ПО», «КБ», «СЛ») — не служебное слово, даже если пишется так же
	if (/^[А-ЯЁ]{2,4}$/.test(word)) return lower;
	if (STOP_WORDS.has(lower)) return null;
	if (lower.length === 1 && !/\d/.test(lower)) return null;
	if (/[а-я]/.test(lower)) return russian.stem(lower);
	if (/^[a-z]+$/.test(lower)) return english.stem(lower);
	return lower;
}

/** запрос из одних служебных слов («по», «до») — скорее всего, сокращение, набранное строчными */
export function onlyStopWords(text: string): boolean {
	const words = tokenize(text);
	return words.length > 0 && words.every((word) => STOP_WORDS.has(word.toLowerCase().replace(/ё/g, 'е')));
}

/** Фраза целиком в нормализованном виде — для сравнения названия с запросом */
export function normalizePhrase(text: string): string {
	return tokenize(text)
		.map(normalizeTerm)
		.filter(Boolean)
		.join(' ');
}

/**
 * Стемы для LIKE-поиска: каждый значимый токен запроса приводится к основе.
 * Если значимых слов нет (пусто или только стоп-слова), возвращает исходный текст строчными.
 * Используется в find-методах резолверов: WHERE title LIKE '%stem0%' AND title LIKE '%stem1%'.
 */
export function stemLikeTerms(text: string): string[] {
	const stems = tokenize(text).map(normalizeTerm).filter(Boolean) as string[];
	return stems.length > 0 ? stems : [text.toLowerCase()];
}

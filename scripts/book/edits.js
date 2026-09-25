/**
 * Ручные правки поверх собранной книги: что-то из вёрстки на сайте не нужно (логотип и ссылка
 * издателя), а где-то вместо текста должен стоять готовый лист (сюжетный журнал). Правки живут
 * в настройках книги, поэтому переживают пересборку.
 *
 *   dropBlocks    — id блоков, которые выкидываем из любой главы
 *   dropText      — абзацы, совпадающие с этой строкой целиком
 *   chapterEntries — содержимое главы целиком, ключ — её порядковый номер
 *   transform     — функция, переписывающая собранное содержимое главы (блоки, которых на сайте нет)
 */

const {chapterHeadings} = require('./headings');

function drop(node, blocks, texts) {
	if (Array.isArray(node)) {
		return node
			.filter((entry) => {
				if (typeof entry === 'string') return !texts.includes(entry.trim());
				return !(entry && typeof entry.id === 'string' && blocks.includes(entry.id));
			})
			.map((entry) => drop(entry, blocks, texts));
	}
	if (!node || typeof node !== 'object') return node;

	const copy = {};
	for (const key of Object.keys(node)) copy[key] = drop(node[key], blocks, texts);
	return copy;
}

function applyEdits(chapters, book) {
	const blocks = book.dropBlocks || [];
	const texts = book.dropText || [];
	const replaced = book.chapterEntries || {};
	const settings = new Map((book.chapters || []).map((chapter) => [chapter.order, chapter]));

	return chapters.map((chapter) => {
		const entries = replaced[chapter.order];
		const replacedContent = entries
			? {...chapter.content, entries: JSON.parse(JSON.stringify(entries))}
			: chapter.content;
		const content = blocks.length || texts.length ? drop(replacedContent, blocks, texts) : replacedContent;
		const transformed = typeof book.transform === 'function' ? book.transform(content) : content;
		// оглавление считаем по тому, что осталось: у сюжетного журнала от старого текста не остаётся ничего
		return {...chapter, content: transformed, headings: chapterHeadings(settings.get(chapter.order), transformed)};
	});
}

module.exports = {applyEdits};

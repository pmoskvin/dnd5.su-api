const fs = require('fs');
const path = require('path');
const {flattenTags} = require('../book/tags');
const {translationMemory, translate, xliffUnits, taskUnits} = require('./xliff');

/**
 * Русское дерево книги 5etools: строки заменяются переводом из xliff, разметка 5etools — простым текстом.
 * node scripts/rules/translate-book.js <book.json> <папка xliff> <out.json> [папка заданий перевода]
 * Перевод заданий (целые абзацы) важнее сегментов xliff: при разборе берётся самый длинный совпавший кусок.
 * Рядом с out — отчёт: доля переведённого текста по главам и абзацы, где сегмент не нашёлся.
 */
const [bookFile, xliffDir, outFile, tasksDir] = process.argv.slice(2);
const memory = translationMemory([...(tasksDir ? taskUnits(tasksDir) : []), ...xliffUnits(xliffDir)]);
const book = JSON.parse(fs.readFileSync(bookFile, 'utf8'));
const data = book.bookData ? book.bookData[0].data : book.data;

/** поля объектов 5etools, где лежит текст для читателя */
const TEXT_KEYS = new Set(['name', 'caption', 'title', 'entry', 'entries', 'items', 'rows', 'colLabels', 'colLabelRows', 'headerEntries', 'trigger', 'actionEntries', 'footnotes', 'by', 'roll']);

const stats = {chars: 0, covered: 0, missed: []};
let chapterStats;

function translateString(text, where) {
	const plain = flattenTags(text);
	if (!/[A-Za-z]/.test(plain)) return plain;
	const result = translate(memory, plain);
	const size = plain.length;
	chapterStats.chars += size;
	chapterStats.covered += size * result.covered;
	if (result.covered < 0.98) chapterStats.missed.push({where, en: plain, ru: result.text, covered: Math.round(result.covered * 100)});
	return result.text;
}

function walk(node, where, key) {
	if (typeof node === 'string') return key && !TEXT_KEYS.has(key) ? node : translateString(node, where);
	if (Array.isArray(node)) return node.map((child) => walk(child, where, key));
	if (!node || typeof node !== 'object') return node;
	// «Craft:» + «Arcane Focus. You…» в переводе — одна строка: пункт с подписью через двоеточие переводится целиком
	if (node.type === 'item' && /:$/.test(node.name || '') && typeof node.entry === 'string') {
		return {type: 'item', entry: translateString(`${node.name} ${node.entry}`, where), en: flattenTags(node.name), joined: true};
	}
	const copy = {};
	const here = node.name ? `${where} / ${flattenTags(node.name)}` : where;
	for (const [k, value] of Object.entries(node)) {
		if (typeof value === 'string' && !TEXT_KEYS.has(k)) copy[k] = value;
		else copy[k] = walk(value, here, k);
	}
	if (node.name) copy.en = flattenTags(node.name);
	return copy;
}

const chapters = data.map((chapter) => {
	chapterStats = {chars: 0, covered: 0, missed: []};
	const ru = walk(chapter, '', null);
	ru.en = flattenTags(chapter.name || '');
	ru.coverage = chapterStats.chars ? Math.round((chapterStats.covered / chapterStats.chars) * 1000) / 10 : 100;
	stats.chars += chapterStats.chars;
	stats.covered += chapterStats.covered;
	ru.missedCount = chapterStats.missed.length;
	stats.missed.push(...chapterStats.missed.map((m) => ({chapter: chapter.name, ...m})));
	return ru;
});

fs.writeFileSync(outFile, JSON.stringify(chapters, null, '\t'));
const report = [
	`сегментов в памяти: ${memory.bySource.size} (из ${memory.total})`,
	`переведено: ${Math.round((stats.covered / stats.chars) * 1000) / 10}%`,
	...chapters.map((c) => `${c.coverage}%\t${c.missedCount}\t${c.en}`),
	'',
	...stats.missed.map((m) => `[${m.chapter}] ${m.where} (${m.covered}%)\n  EN: ${m.en}\n  RU: ${m.ru}`),
];
fs.writeFileSync(outFile.replace(/\.json$/, '-report.txt'), report.join('\n'));
console.log(report.slice(0, chapters.length + 3).join('\n'));

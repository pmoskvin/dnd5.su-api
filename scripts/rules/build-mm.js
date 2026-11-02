const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

process.env.RULES_WORK = 'D:/OneDrive/Папка 1 прогон/правила/mm2024';
const {readChapter} = require('./sections');
const {renderBlocks} = require('./render-blocks');
const {loadDictionaries, makeClean} = require('./dmg-text');

/**
 * Правила из введения «Энциклопедии чудовищ» 2024 (вёрстка MM_HW.idml, история с введением):
 * разбор блока параметров дописывается в статью «Блок параметров», описание чудовища — новая статья.
 * Без --apply пишет out/mm-rules.json; с --apply — в базу (дописка повторно не дописывается).
 */
const WORK = process.env.RULES_WORK;
const OUT = path.join(WORK, 'out');
const BOOK = 'XMM';
const STORY = 'u8a79b';
const apply = process.argv.includes('--apply');

const ARTICLES = [
	{id: 'stat-block', into: true, parts: ['Обзор блока параметров', 'Блок параметров']},
	{
		id: 'monster-entry',
		title: 'Описание чудовища',
		en: 'Monster Entries',
		alt: ['Сокровища чудовищ', 'Среда обитания'],
		tags: ['monsters'],
		parts: ['Описание чудовища'],
	},
];

/** отсылки к приложениям и главам книги: [было (регулярное выражение), стало] */
const FIXES = [
	[/Правила для блока параметров подробно описаны в глоссарии правил «Книги игрока» и в этом разделе./, 'Правила для блока параметров описаны ниже, понятия из них — в статьях раздела «Правила».'],
	[/Списки чудовищ, (?:упорядоченные|сгруппированные) по ([^,.]+?), приведены в приложении Б./g, 'Отобрать чудовищ по $1 можно фильтром раздела [Чудовища](/monsters).'],
	[/Используйте для вдохновения главу про экипировку из _«Книги игрока»_./, 'Для вдохновения загляните в раздел [Предметы](/items).'],
	[/ ?Они приведены в следующем разделе./, ''],
];

function renderSection(sections, title, base) {
	const self = sections.find((s) => s.level === 1 && s.title === title);
	if (!self) throw new Error(`нет раздела ${title}`);
	const prefix = self.path.join(' > ');
	const lines = [renderBlocks(self.blocks)];
	for (const section of sections) {
		if (!section.path.join(' > ').startsWith(`${prefix} > `)) continue;
		const level = section.path.length - 1 + base - 1;
		lines.push(level <= 2 ? `${'#'.repeat(level + 1)} ${section.title}` : `_*${section.title}.*_`);
		lines.push(renderBlocks(section.blocks));
	}
	return {title: self.title, text: lines.filter(Boolean).join('\n')};
}

async function main() {
	const {sections} = readChapter({file: 'MM_HW', chapter: 'intro', title: 'Введение', stories: [STORY]});
	const db = await mysql.createConnection({host: process.env.DB_HOST, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME});
	const [rows] = await db.query('SELECT id, title, alternativeTitles, description, source FROM rule');
	const existing = new Map(rows.map((row) => [row.id, row]));
	const backup = new Map(JSON.parse(fs.readFileSync('D:/OneDrive/Папка 1 прогон/правила/dmg2024/rule-backup-before-dmg.json', 'utf8')).map((row) => [row.id, row]));
	const {dictionaries} = await loadDictionaries(rows, ARTICLES.filter((a) => !a.into).map((a) => ({id: a.id, titles: [a.title, ...(a.alt || [])]})));
	const clean = makeClean({dictionaries, ruleIds: new Set([...existing.keys(), ...ARTICLES.map((a) => a.id)])});

	const result = ARTICLES.map((article) => {
		const pieces = article.parts.map((part, index) => {
			const first = index === 0 && !article.into;
			const rendered = renderSection(sections, part, first ? 1 : 2);
			return first ? rendered.text : `## ${rendered.title}\n${rendered.text}`;
		});
		let text = pieces.join('\n').replace(/[  ]/g, ' ');
		for (const [from, to] of FIXES) text = text.replace(from, to);
		return {...article, text: clean(text, article.id)};
	});

	fs.mkdirSync(OUT, {recursive: true});
	fs.writeFileSync(path.join(OUT, 'mm-rules.json'), JSON.stringify(result, null, '\t'));
	console.log(result.map((r) => `${r.id}: ${r.text.length} знаков`).join('; '));

	if (apply) {
		for (const r of result) {
			const row = existing.get(r.id);
			if (r.into) {
				// дописка строится от статьи до DMG и MM: повторный запуск заменяет прежнюю дописку
				const before = backup.get(r.id);
				if (!before) throw new Error(`${r.id}: нет в копии базы`);
				row.description = before.description;
				const source = [...(row.source || []).filter((s) => s.book !== BOOK), {book: BOOK, page: null}];
				await db.query('UPDATE rule SET description = ?, source = ? WHERE id = ?', [`${row.description.trim()}\n${r.text}`, JSON.stringify(source), r.id]);
			} else {
				const summary = r.text.split('\n').find((line) => line.trim() && !/^(#|\[|\||\*\s)/.test(line)) || '';
				await db.query(
					'INSERT INTO rule (id, title, originalTitle, alternativeTitles, parentId, tags, summary, description, source) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE title = VALUES(title), alternativeTitles = VALUES(alternativeTitles), tags = VALUES(tags), summary = VALUES(summary), description = VALUES(description), source = VALUES(source)',
					[r.id, r.title, r.en, r.alt.join(','), r.tags.join(','), summary, r.text, JSON.stringify([{book: BOOK, page: null}])],
				);
			}
		}
		console.log('в базе: готово');
	}
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

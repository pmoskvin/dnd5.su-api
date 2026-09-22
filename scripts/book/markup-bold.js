/**
 * Дометка чудовищ в уже собранных главах. Полужирным в книге набраны чудовища, но часть форм
 * словарь не узнавал, и такие куски остались без ссылки. Скрипт проходит по главам в базе и
 * размечает только полужирные куски: остальной текст и ручные правки он не трогает.
 *
 *   node scripts/book/markup-bold.js            # что изменится
 *   node scripts/book/markup-bold.js --apply    # записать
 */
require('dotenv').config();
const mysql = require('mysql2/promise');

const {buildIndex, markupText} = require('./markup');
const {loadDictionary} = require('./markup-dictionary');

/** знаки препинания вокруг полужирного ставят по-разному: «*текст,*» и «*текст*,» — это одно и то же */
const tidy = (text) => text.replace(/\*([^*\n]*?)([,.;:!?)]*)\*/g, (_, inner, tail) => `*${inner}*${tail}`);

/** ссылки, развёрнутые обратно в полужирный: так видно, что разметка ничего не съела и не добавила */
const restored = (text) => tidy(text.replace(/\{@monster [^,}]+, ([^}]*)\}/g, '*$1*'));

async function main() {
	const apply = process.argv.includes('--apply');
	const entries = await loadDictionary();
	const dictionaries = {bold: buildIndex(entries.filter((entry) => entry.kind === 'monster'))};

	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});

	const [rows] = await connection.query('SELECT id, content FROM book_chapter');
	let changed = 0;
	let links = 0;

	for (const row of rows) {
		const content = typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
		if (!Array.isArray(content.paragraphs)) continue;
		let touched = false;

		for (const paragraph of content.paragraphs) {
			const marked = markupText(paragraph.text, dictionaries, new Map());
			if (marked === paragraph.text) continue;
			// у сноски под таблицей своя одиночная звёздочка, и разметка принимает её за начало полужирного,
			// заодно размечая всё до следующей. Берём только те параграфы, где каждая новая ссылка
			// разворачивается обратно ровно в тот полужирный кусок, который в тексте и был
			if (restored(marked) !== tidy(paragraph.text)) {
				console.log(`${row.id}/${paragraph.id}: пропущен, разметка изменила бы текст`);
				continue;
			}
			touched = true;
			for (const [index, line] of marked.split('\n').entries()) {
				const was = paragraph.text.split('\n')[index];
				if (was === line) continue;
				links += (line.match(/\{@monster/g) || []).length - (was.match(/\{@monster/g) || []).length;
				console.log(`${row.id}/${paragraph.id}\n  было:  ${was.slice(0, 160)}\n  стало: ${line.slice(0, 160)}`);
			}
			paragraph.text = marked;
		}

		if (!touched) continue;
		changed++;
		if (apply) await connection.query('UPDATE book_chapter SET content = ? WHERE id = ?', [JSON.stringify(content), row.id]);
	}

	console.log(`глав изменилось: ${changed}, новых ссылок на чудовищ: ${links}`);
	if (!apply) console.log('это прогон без записи, для записи нужен --apply');
	await connection.end();
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

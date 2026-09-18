const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');
const {applyEdits} = require('./edits');
const {flattenHeadings} = require('./build-ru');

/**
 * Применяет ручные правки книги (`dropBlocks`, `dropText`, `chapterEntries`) к уже собранным главам:
 * к рабочим файлам пайплайна и, с `--apply`, к базе разработки. При полной пересборке то же самое
 * делает build-ru.js — здесь это нужно, чтобы не гонять всю цепочку заново.
 */
function editFile(file, book) {
	if (!fs.existsSync(file)) return null;
	const chapters = JSON.parse(fs.readFileSync(file, 'utf8'));
	const next = applyEdits(chapters, book);
	fs.writeFileSync(file, JSON.stringify(next, null, '\t'), 'utf8');
	return path.basename(file);
}

async function apply(book) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});

	const [rows] = await connection.query('SELECT id, `order`, content FROM book_chapter WHERE bookId = ?', [book.id]);
	for (const row of rows) {
		const content = typeof row.content === 'string' ? JSON.parse(row.content) : row.content;
		const [edited] = applyEdits([{order: row.order, content}], book);
		await connection.query('UPDATE book_chapter SET content = ?, headings = ? WHERE id = ?', [
			JSON.stringify(edited.content),
			JSON.stringify(flattenHeadings(edited.content.entries)),
			row.id,
		]);
	}

	console.log(`глав в базе поправлено: ${rows.length}`);
	await connection.end();
}

async function main() {
	const book = ensureDirs(loadBook());
	for (const file of [book.ruFile, book.ruLinkedFile]) {
		const name = editFile(file, book);
		if (name) console.log(`поправлен ${name}`);
	}

	if (process.argv.includes('--apply')) await apply(book);
	else console.log('без --apply база не тронута');
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

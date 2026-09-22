const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook} = require('./config');
const {chapterForDatabase, isParagraphs} = require('./paragraphs');

/**
 * Перевод уже лежащих в базе глав книги из дерева в параграфы — для книги, залитой с прода
 * в старом формате. Главы в новом формате не трогает; при расхождении текста не пишет ничего.
 *
 *   node scripts/book/convert-db.js pabtso
 */
async function main() {
	const book = loadBook();
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		port: process.env.DB_PORT,
		charset: 'utf8mb4_general_ci',
	});
	const [rows] = await connection.query('SELECT id, `order`, content FROM `book_chapter` WHERE bookId = ?', [book.id]);
	const updates = [];
	for (const row of rows) {
		const chapter = {...row, content: typeof row.content === 'string' ? JSON.parse(row.content) : row.content};
		if (isParagraphs(chapter.content)) continue;
		const settings = book.chapters.find((item) => item.order === chapter.order);
		updates.push({id: chapter.id, ...chapterForDatabase(chapter, settings)});
	}
	await connection.beginTransaction();
	for (const {id, content, headings} of updates) {
		await connection.query('UPDATE `book_chapter` SET content = ?, headings = ?, toc = NULL WHERE id = ?', [
			JSON.stringify(content),
			JSON.stringify(headings),
			id,
		]);
		console.log(`${id}: параграфов ${content.paragraphs.length}, заголовков ${headings.length}`);
	}
	await connection.commit();
	await connection.end();
}

main().catch((error) => {
	console.error(error.message);
	process.exit(1);
});

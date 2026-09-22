const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

/**
 * Только оглавление книги: `UPDATE` по каждой главе. Нужен, когда текст глав на проде уже лежит,
 * а поменялись заголовки — например, у главы убрали оглавление или пересчитали его после правок.
 * Берётся из базы разработки, то есть ровно то, что видно на деве.
 *
 *   node scripts/book/headings-sql.js pabtso
 */
function quote(raw) {
	if (raw === null || raw === undefined) return 'NULL';
	const text = typeof raw === 'string' ? raw : JSON.stringify(raw);
	return `'${text.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

async function main() {
	const book = ensureDirs(loadBook());
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});

	const [rows] = await connection.query('SELECT `id`, `order`, `title`, `headings` FROM `book_chapter` WHERE bookId = ?', [
		book.id,
	]);
	rows.sort((first, second) => (first.order || 0) - (second.order || 0));
	await connection.end();

	const stamp = new Date().toISOString().slice(0, 10);
	const lines = [`-- Оглавление книги ${book.id}: ${rows.length} глав, сгенерировано scripts/book/headings-sql.js, ${stamp}`, ''];
	for (const row of rows) {
		const headings = JSON.parse(JSON.stringify(row.headings || []));
		lines.push(
			`-- ${row.title}: заголовков ${headings.length}`,
			'UPDATE `book_chapter` SET `headings` = ' + quote(row.headings) + ` WHERE \`id\` = ${quote(row.id)};`,
			'',
		);
	}

	const target = process.env.MIGRATION_DIR || path.dirname(path.dirname(book.work));
	const out = path.join(target, `${book.id} — оглавление ${stamp}.sql`);
	fs.writeFileSync(out, lines.join('\n'), 'utf8');

	const size = (fs.statSync(out).size / 1024).toFixed(0);
	console.log(`SQL: ${out} (${rows.length} глав, ${size} КБ)`);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

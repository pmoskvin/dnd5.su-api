const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

/**
 * Главы книги для прода: `DELETE` по книге, дальше по одному `INSERT` на главу — в `out/chapters.sql`,
 * откуда их забирает `migration.js`. Берутся из базы разработки, то есть ровно то, что видно на деве.
 * Текст и оглавление главы идут шестнадцатеричными кусками: в них нет кавычек, слешей и точек с запятой,
 * поэтому файл не ломает sql-клиент, который сам делит его на запросы.
 *
 *   node scripts/book/chapters-sql.js pabtso
 */
const COLUMNS = ['id', 'bookId', 'order', 'title', 'label', 'part', 'page', 'endPage', 'toc', 'content', 'headings'];

/** колонки, которые собираются из кусков в переменную перед INSERT */
const LONG = ['content', 'headings'];

/** символов в куске: кириллица — два байта, строка файла выходит около 64 КБ */
const CHUNK = 16000;

function text(raw) {
	return typeof raw === 'string' ? raw : JSON.stringify(raw);
}

function quote(raw) {
	if (raw === null || raw === undefined) return 'NULL';
	if (typeof raw === 'number') return String(raw);
	return `'${text(raw).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

/** режем по символам, а не по байтам: разрез посреди буквы даёт неверный utf8 */
function hexChunks(raw) {
	const chars = Array.from(text(raw));
	const chunks = [];
	for (let start = 0; start < chars.length; start += CHUNK) {
		const hex = Buffer.from(chars.slice(start, start + CHUNK).join(''), 'utf8').toString('hex');
		chunks.push(`CONVERT(0x${hex} USING utf8mb4)`);
	}
	return chunks.length ? chunks : ["''"];
}

function setVariable(name, raw) {
	if (raw === null || raw === undefined) return `SET @${name} = NULL;`;
	return `SET @${name} = CONCAT(\n${hexChunks(raw).join(',\n')}\n);`;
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

	const names = COLUMNS.map((column) => `\`${column}\``).join(', ');
	// без ORDER BY: MySQL сортирует строки целиком, а в них текст главы — порядок наводим уже здесь
	const [rows] = await connection.query(`SELECT ${names} FROM \`book_chapter\` WHERE bookId = ?`, [book.id]);
	rows.sort((first, second) => (first.order || 0) - (second.order || 0));
	await connection.end();

	const stamp = new Date().toISOString().slice(0, 10);
	const lines = [
		`-- Главы книги ${book.id}: ${rows.length}, сгенерировано scripts/book/chapters-sql.js, ${stamp}`,
		'',
		`DELETE FROM \`book_chapter\` WHERE \`bookId\` = ${quote(book.id)};`,
		'',
	];

	for (const row of rows) {
		lines.push(`-- ${row.id}`);
		for (const column of LONG) lines.push(setVariable(column, row[column]));
		const values = COLUMNS.map((column) => (LONG.includes(column) ? `@${column}` : quote(row[column]))).join(', ');
		lines.push(`INSERT INTO \`book_chapter\` (${names}) VALUES (${values});`, '');
	}

	const out = path.join(book.out, 'chapters.sql');
	fs.writeFileSync(out, lines.join('\n') + '\n', 'utf8');

	const size = (fs.statSync(out).size / 1024 / 1024).toFixed(1);
	console.log(`SQL: ${out} (${rows.length} глав, ${size} МБ)`);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

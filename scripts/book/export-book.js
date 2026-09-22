const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

/**
 * Запись самой книги для прода: название, описание и обложку заполняет администратор на сайте,
 * поэтому они берутся из базы разработки, а не из настроек книги.
 */
const COLUMNS = [
	'id',
	'title',
	'originalTitle',
	'alternativeTitles',
	'group',
	'level',
	'storyline',
	'publishedAt',
	'available',
	'order',
	'cover',
	'description',
];

function quote(value) {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return String(value);
	if (value instanceof Date) {
		const pad = (part) => String(part).padStart(2, '0');
		return `'${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}'`;
	}
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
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
	const [rows] = await connection.query(`SELECT ${names} FROM \`book\` WHERE id = ?`, [book.id]);
	await connection.end();

	if (!rows.length) throw new Error(`Книги ${book.id} нет в базе разработки`);

	const values = COLUMNS.map((column) => quote(rows[0][column])).join(', ');
	// обложку, описание и флаг публикации администратор заводит на проде сам: не перетираем
	const keep = new Set(['id', 'cover', 'description', 'available']);
	const updates = COLUMNS.filter((column) => !keep.has(column))
		.map((column) => `\`${column}\` = VALUES(\`${column}\`)`)
		.join(', ');
	const sql = [
		`-- Книга ${book.id}, сгенерировано scripts/book/export-book.js`,
		`INSERT INTO \`book\` (${names}) VALUES (${values})`,
		`ON DUPLICATE KEY UPDATE ${updates};`,
	].join('\n');

	const file = path.join(book.out, 'book.sql');
	fs.writeFileSync(file, sql, 'utf8');
	console.log(`SQL: ${file}`);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

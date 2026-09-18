const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const fs = require('fs');
const mysql = require('mysql2/promise');

const {loadBook} = require('./config');

const book = loadBook();

const COLUMNS = [
	'id',
	'bookId',
	'order',
	'title',
	'label',
	'originalTitle',
	'originalLabel',
	'page',
	'endPage',
	'content',
	'originalContent',
	'headings',
	'originalHeadings',
];

function quote(value) {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return String(value);
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function chapterRow(chapter, english) {
	return [
		chapter.id,
		book.id,
		chapter.order,
		chapter.title,
		chapter.label,
		chapter.originalTitle,
		chapter.originalLabel,
		chapter.page,
		chapter.endPage,
		JSON.stringify(chapter.content),
		english ? JSON.stringify(english.content) : null,
		JSON.stringify(chapter.headings),
		english ? JSON.stringify(english.headings) : null,
	];
}

async function apply(rows) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});

	const [tables] = await connection.query("SHOW TABLES LIKE 'book_chapter'");
	if (!tables.length) {
		console.error('Нет таблицы book_chapter — перезапустите API, он создаёт таблицы по сущностям сам');
		await connection.end();
		process.exitCode = 1;
		return;
	}

	const names = COLUMNS.map((column) => `\`${column}\``).join(', ');
	const updates = COLUMNS.filter((column) => column !== 'id')
		.map((column) => `\`${column}\` = VALUES(\`${column}\`)`)
		.join(', ');

	for (const row of rows) {
		await connection.query(
			`INSERT INTO \`book_chapter\` (${names}) VALUES (${COLUMNS.map(() => '?').join(', ')})
			ON DUPLICATE KEY UPDATE ${updates}`,
			row,
		);
	}

	const [count] = await connection.query('SELECT count(*) n FROM book_chapter WHERE bookId = ?', [book.id]);
	console.log(`глав в базе: ${count[0].n}`);
	await connection.end();
}

async function main() {
	const source = fs.existsSync(book.ruLinkedFile) ? book.ruLinkedFile : book.ruFile;
	const ru = JSON.parse(fs.readFileSync(source, 'utf8'));
	const en = new Map(JSON.parse(fs.readFileSync(book.enFile, 'utf8')).map((chapter) => [chapter.id, chapter]));
	const rows = ru.map((chapter) => chapterRow(chapter, en.get(chapter.id)));

	const names = COLUMNS.map((column) => `\`${column}\``).join(', ');
	const updates = COLUMNS.filter((column) => column !== 'id')
		.map((column) => `\`${column}\` = VALUES(\`${column}\`)`)
		.join(', ');
	const sql = [
		`-- Главы книги ${book.id}: ${rows.length}, сгенерировано scripts/book/import-db.js`,
		...rows.map((row) => `INSERT INTO \`book_chapter\` (${names}) VALUES (${row.map(quote).join(', ')})\nON DUPLICATE KEY UPDATE ${updates};`),
	].join('\n');
	const file = path.join(book.out, 'chapters.sql');
	fs.writeFileSync(file, sql, 'utf8');
	console.log(`SQL: ${file} (${rows.length} глав)`);

	if (process.argv.includes('--apply')) await apply(rows);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

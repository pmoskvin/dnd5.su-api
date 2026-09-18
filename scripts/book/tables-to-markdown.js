const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');
const {convertTables} = require('./table');

/**
 * Разовый перевод уже собранных глав на хранение таблиц разметкой: правит рабочие файлы пайплайна
 * и, с `--apply`, главы в базе разработки. SQL для прода после этого пересобирает import-db.js.
 */
function countTables(node, counter = {old: 0, markdown: 0}) {
	if (Array.isArray(node)) {
		node.forEach((item) => countTables(item, counter));
		return counter;
	}
	if (!node || typeof node !== 'object') return counter;
	if (node.type === 'table') counter[Array.isArray(node.rows) ? 'old' : 'markdown'] += 1;
	for (const key of Object.keys(node)) countTables(node[key], counter);
	return counter;
}

function convertFile(file) {
	if (!fs.existsSync(file)) return null;
	const chapters = JSON.parse(fs.readFileSync(file, 'utf8'));
	const before = countTables(chapters);
	const next = convertTables(chapters);
	fs.writeFileSync(file, JSON.stringify(next, null, '\t'), 'utf8');
	return {file: path.basename(file), ...before, after: countTables(next)};
}

async function apply(book) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});

	const [rows] = await connection.query('SELECT id, content, originalContent FROM book_chapter WHERE bookId = ?', [
		book.id,
	]);

	let changed = 0;
	for (const row of rows) {
		const parse = (value) => (typeof value === 'string' ? JSON.parse(value) : value);
		const content = row.content ? convertTables(parse(row.content)) : null;
		const original = row.originalContent ? convertTables(parse(row.originalContent)) : null;
		await connection.query('UPDATE book_chapter SET content = ?, originalContent = ? WHERE id = ?', [
			content ? JSON.stringify(content) : null,
			original ? JSON.stringify(original) : null,
			row.id,
		]);
		changed += 1;
	}

	console.log(`глав в базе обновлено: ${changed}`);
	await connection.end();
}

async function main() {
	const book = ensureDirs(loadBook());
	for (const file of [book.ruFile, book.ruLinkedFile, book.enFile]) {
		const result = convertFile(file);
		if (result) console.log(`${result.file}: было таблиц старого вида ${result.old}, стало ${result.after.old}`);
	}

	if (process.argv.includes('--apply')) await apply(book);
	else console.log('без --apply база не тронута');
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

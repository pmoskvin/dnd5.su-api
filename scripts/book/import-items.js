const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook, ensureDirs} = require('./config');

const COLUMNS = ['id', 'title', 'originalTitle', 'description', 'type', 'rarity', 'wondrous', 'reqAttune', 'reqAttuneText', 'weight', 'source'];
/** у заведённых раньше предметов свой перевод описания: его не трогаем, остальное приводим к книге */
const KEEP_COLUMNS = COLUMNS.filter((column) => column !== 'description');

function row(item, columns) {
	const values = {
		id: item.id,
		title: item.title,
		originalTitle: item.originalTitle,
		description: item.description || '',
		type: item.type || null,
		rarity: item.rarity || null,
		wondrous: item.wondrous ? 1 : 0,
		reqAttune: item.reqAttune ? 1 : 0,
		reqAttuneText: item.reqAttuneText || null,
		weight: item.weight ?? null,
		source: JSON.stringify(item.source),
	};
	return columns.map((column) => values[column]);
}

function quote(value) {
	if (value === null || value === undefined) return 'NULL';
	if (typeof value === 'number') return String(value);
	return `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
}

function insertSql(rows, columns) {
	if (!rows.length) return '';
	const names = columns.map((c) => `\`${c}\``).join(', ');
	const values = rows.map((r) => `(${r.map(quote).join(', ')})`).join(',\n');
	const updates = columns
		.filter((c) => c !== 'id')
		.map((c) => `\`${c}\` = VALUES(\`${c}\`)`)
		.join(', ');
	return `INSERT INTO \`item\` (${names}) VALUES\n${values}\nON DUPLICATE KEY UPDATE ${updates};\n`;
}

async function apply(items, kept) {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
		charset: 'utf8mb4_general_ci',
	});
	for (const [list, columns] of [
		[items, COLUMNS],
		[kept, KEEP_COLUMNS],
	]) {
		for (const item of list) {
			await connection.query(
				`INSERT INTO \`item\` (${columns.map((c) => `\`${c}\``).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})
				ON DUPLICATE KEY UPDATE ${columns.filter((c) => c !== 'id').map((c) => `\`${c}\` = VALUES(\`${c}\`)`).join(', ')}`,
				row(item, columns),
			);
		}
	}
	const all = [...items, ...kept];
	const [rows] = await connection.query('SELECT count(*) n FROM item WHERE id IN (?)', [all.map((i) => i.id)]);
	console.log(`предметов в базе: ${rows[0].n}`);
	await connection.end();
}

async function main() {
	const book = ensureDirs(loadBook());
	const all = JSON.parse(fs.readFileSync(path.join(book.out, 'items.json'), 'utf8'));
	const items = all.filter((item) => !item.keep);
	const kept = all.filter((item) => item.keep);
	const file = path.join(book.out, 'items.sql');
	const sql = [
		`-- Предметы ${book.id}: ${items.length} записей`,
		insertSql(items.map((item) => row(item, COLUMNS)), COLUMNS),
		kept.length ? `-- Заведены раньше книги: обновляем всё, кроме описания (${kept.length})` : '',
		insertSql(kept.map((item) => row(item, KEEP_COLUMNS)), KEEP_COLUMNS),
	]
		.filter(Boolean)
		.join('\n');
	fs.writeFileSync(file, sql, 'utf8');
	console.log(`SQL: ${file} (${items.length} предметов, ${kept.length} с сохранением описания)`);
	if (process.argv.includes('--apply')) await apply(items, kept);
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

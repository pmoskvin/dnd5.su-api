// Выгрузка сущностей для заполнения props: node dump.js <feature|item|spell|feat|specie|origin> <id> [id…]
// Печатает описание без разметки, текущие props/choose, основу предмета и столбцы таблицы класса-владельца.
const P = 'D:/IdeaProjects/dnd-api/node_modules/';
require(P + 'dotenv').config({path: 'D:/IdeaProjects/dnd-api/.env', quiet: true});
const mysql = require(P + 'mysql2/promise');

const [table, ...ids] = process.argv.slice(2);
if (!table || !ids.length) {
	console.error('node dump.js <feature|item|spell|feat|specie|origin> <id> [id…]');
	process.exit(1);
}
const clean = (text) =>
	String(text || '')
		.replace(/\{@\w+ [^,}]+, ([^}]+)\}/g, '$1')
		.replace(/\{@\w+ ([^}]+)\}/g, '$1');

(async () => {
	const env = process.env;
	const db = await mysql.createConnection({
		host: env.DB_HOST,
		user: env.DB_USERNAME,
		password: env.DB_PASSWORD,
		database: env.DB_NAME,
	});
	const query = (sql, args) => db.query(sql, args).then((result) => result[0]);
	const columns = (await query(`SHOW COLUMNS FROM ${table}`)).map((column) => column.Field);
	const titleColumn = columns.includes('title') ? 'title' : 'name';
	const extra = ['baseItemId', 'classId', 'subClassId', 'level'].filter((column) => columns.includes(column));
	const rows = await query(
		`SELECT id, ${titleColumn} AS title, description, props, choose${extra.map((column) => `, ${column}`).join('')}
		 FROM ${table} WHERE id IN (?)`,
		[ids],
	);
	for (const id of ids.filter((wanted) => !rows.some((row) => row.id === wanted))) console.log(`!!! нет ${table} ${id}`);
	for (const row of rows) {
		console.log(`\n=== ${row.id} | ${row.title}`);
		for (const column of extra) if (row[column] != null) console.log(`${column}: ${row[column]}`);
		console.log(clean(row.description));
		console.log('props:', JSON.stringify(row.props));
		console.log('choose:', JSON.stringify(row.choose));
		if (table === 'feature' && row.classId) {
			const [cls] = await query('SELECT `columns` FROM class WHERE id = ?', [row.classId]);
			if (cls) console.log('столбцы таблицы класса:', JSON.stringify(cls.columns));
		}
	}
	await db.end();
})().catch((error) => {
	console.error(error.message);
	process.exit(1);
});

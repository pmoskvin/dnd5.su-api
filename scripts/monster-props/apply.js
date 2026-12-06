const fs = require('fs');
const path = require('path');
const {connect} = require('./db');

const args = process.argv.slice(2);
const force = args.includes('--force');
const sqlIndex = args.indexOf('--sql');
const sqlPath = sqlIndex >= 0 ? args[sqlIndex + 1] : path.join(__dirname, 'out', 'monster-props-prod.sql');
const appliedPath = path.join(__dirname, 'out', 'applied.json');

const quote = (value) => `'${value.replace(/\\/g, '\\\\').replace(/'/g, "''")}'`;

const normalize = (value) => {
	if (Array.isArray(value)) return value.map(normalize);
	if (value && typeof value === 'object') {
		return Object.fromEntries(
			Object.keys(value)
				.sort()
				.map((key) => [key, normalize(value[key])]),
		);
	}
	return value;
};

const same = (a, b) => JSON.stringify(normalize(a)) === JSON.stringify(normalize(b));

async function main() {
	const props = JSON.parse(fs.readFileSync(path.join(__dirname, 'out', 'props.json'), 'utf8'));
	const applied = fs.existsSync(appliedPath) ? JSON.parse(fs.readFileSync(appliedPath, 'utf8')) : {};
	const db = await connect();
	const [columns] = await db.query("SHOW COLUMNS FROM monster_trait LIKE 'props'");
	if (!columns.length) {
		await db.query('ALTER TABLE monster_trait ADD props json NULL');
		console.log('добавлена колонка monster_trait.props');
	}
	const [rows] = await db.query('SELECT id, props FROM monster_trait');
	const current = new Map(rows.map((r) => [r.id, r.props]));
	const sql = [
		'-- monster_trait.props: данные для боя по ходам (scripts/monster-props)',
		'ALTER TABLE monster_trait ADD props json NULL;',
		'',
		'START TRANSACTION;',
	];
	const stats = {written: 0, unchanged: 0, edited: 0};
	for (const [id, value] of Object.entries(props)) {
		if (!current.has(id)) continue;
		if (value !== null) {
			sql.push(
				`UPDATE monster_trait SET props = ${quote(JSON.stringify(value))} WHERE id = ${quote(id)} AND props IS NULL;`,
			);
		}
		const now = current.get(id);
		if (same(now, value)) {
			stats.unchanged++;
			applied[id] = value;
			continue;
		}
		const ours = now === null || force || (id in applied && same(now, applied[id]));
		if (!ours) {
			stats.edited++;
			continue;
		}
		await db.query('UPDATE monster_trait SET props = ? WHERE id = ?', [
			value === null ? null : JSON.stringify(value),
			id,
		]);
		applied[id] = value;
		stats.written++;
	}
	sql.push('COMMIT;', '');
	fs.writeFileSync(sqlPath, sql.join('\n'));
	fs.writeFileSync(appliedPath, JSON.stringify(applied));
	await db.end();
	console.log(
		`записано ${stats.written}, без изменений ${stats.unchanged}, правлено вручную и не тронуто ${stats.edited}; SQL для прода: ${sqlPath}`,
	);
}

main().catch((e) => {
	console.error(e);
	process.exit(1);
});

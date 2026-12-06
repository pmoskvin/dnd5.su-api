const fs = require('fs');
const path = require('path');
const {connect} = require('./db');
const {validateAll} = require('./validate');

const args = process.argv.slice(2);
const sqlIndex = args.indexOf('--sql');
const sqlPath = sqlIndex >= 0 ? args[sqlIndex + 1] : path.join(__dirname, 'out', 'spell-combat-prod.sql');
const sourcePath = path.join(__dirname, 'spell-combat.json');
const appliedPath = path.join(__dirname, 'out', 'spell-applied.json');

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

const same = (a, b) => JSON.stringify(normalize(a ?? null)) === JSON.stringify(normalize(b ?? null));

async function main() {
	const combat = JSON.parse(fs.readFileSync(sourcePath, 'utf8'));
	const errors = validateAll(combat);
	if (errors.length) throw new Error(`ошибки схемы:\n${errors.join('\n')}`);
	fs.mkdirSync(path.dirname(appliedPath), {recursive: true});
	const applied = fs.existsSync(appliedPath) ? JSON.parse(fs.readFileSync(appliedPath, 'utf8')) : {};
	const db = await connect();
	const [rows] = await db.query('SELECT id, props FROM spell');
	const current = new Map(rows.map((r) => [r.id, r.props?.combat ?? null]));
	const sql = ['-- spell.props.combat: данные для боя по ходам (scripts/monster-props)', 'START TRANSACTION;'];
	const stats = {written: 0, unchanged: 0, edited: 0, missing: 0, dice: 0};
	const fixesPath = path.join(__dirname, 'spell-dice-fixes.json');
	const fixes = fs.existsSync(fixesPath) ? JSON.parse(fs.readFileSync(fixesPath, 'utf8')) : {};
	const allProps = new Map(rows.map((r) => [r.id, r.props || {}]));
	for (const [id, fix] of Object.entries(fixes)) {
		if (!allProps.has(id)) continue;
		for (const key of ['dice', 'targets']) {
			if (!(key in fix)) continue;
			const value = fix[key];
			const expression =
				value === null
					? `JSON_REMOVE(props, '$.${key}')`
					: `JSON_SET(COALESCE(props, JSON_OBJECT()), '$.${key}', CAST(? AS JSON))`;
			sql.push(
				`UPDATE spell SET props = ${expression.replace('?', () => quote(JSON.stringify(value)))} WHERE id = ${quote(id)};`,
			);
			if (same(allProps.get(id)[key], value)) continue;
			await db.query(
				`UPDATE spell SET props = ${expression} WHERE id = ?`,
				value === null ? [id] : [JSON.stringify(value), id],
			);
			stats.dice++;
		}
	}
	for (const [id, value] of Object.entries(combat)) {
		if (!current.has(id)) {
			stats.missing++;
			continue;
		}
		if (value !== null) {
			sql.push(
				`UPDATE spell SET props = JSON_SET(COALESCE(props, JSON_OBJECT()), '$.combat', CAST(${quote(JSON.stringify(value))} AS JSON)) WHERE id = ${quote(id)} AND JSON_EXTRACT(COALESCE(props, JSON_OBJECT()), '$.combat') IS NULL;`,
			);
		}
		const now = current.get(id);
		if (same(now, value)) {
			stats.unchanged++;
			applied[id] = value;
			continue;
		}
		if (now !== null && !(id in applied && same(now, applied[id]))) {
			stats.edited++;
			continue;
		}
		if (value === null) {
			await db.query("UPDATE spell SET props = JSON_REMOVE(props, '$.combat') WHERE id = ?", [id]);
		} else {
			await db.query(
				"UPDATE spell SET props = JSON_SET(COALESCE(props, JSON_OBJECT()), '$.combat', CAST(? AS JSON)) WHERE id = ?",
				[JSON.stringify(value), id],
			);
		}
		applied[id] = value;
		stats.written++;
	}
	sql.push('COMMIT;', '');
	fs.writeFileSync(sqlPath, sql.join('\n'));
	fs.writeFileSync(appliedPath, JSON.stringify(applied));
	await db.end();
	console.log(
		`записано ${stats.written}, без изменений ${stats.unchanged}, правлено вручную ${stats.edited}, нет в базе ${stats.missing}, исправлено костей ${stats.dice}; SQL: ${sqlPath}`,
	);
}

main().catch((e) => {
	console.error(e.message || e);
	process.exit(1);
});

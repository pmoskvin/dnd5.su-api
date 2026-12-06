const fs = require('fs');
const path = require('path');
const {connect} = require('./db');
const {validateAll} = require('./validate');

const args = process.argv.slice(2);
const sqlIndex = args.indexOf('--sql');
const sqlPath = sqlIndex >= 0 ? args[sqlIndex + 1] : path.join(__dirname, 'out', 'feature-combat-prod.sql');

const SOURCES = [
	{table: 'feature', file: 'feature-combat.json', passive: ['combat']},
	{table: 'item', file: 'item-combat.json', passive: ['equipped', 'attuned', 'combat']},
];
const ACTION_KEYS = ['action', 'bonusAction', 'reaction', 'magicAction', 'free', 'use', 'attack'];
const ITEM_CONTAINERS = ['attuned', 'equipped', 'used'];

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

function setInitiative(node, initiative) {
	let changed = false;
	const walk = (value) => {
		if (Array.isArray(value)) return value.forEach(walk);
		if (!value || typeof value !== 'object') return;
		if (value.companion && typeof value.companion === 'object' && value.companion.initiative !== initiative) {
			value.companion.initiative = initiative;
			changed = true;
		}
		Object.values(value).forEach(walk);
	};
	walk(node);
	return changed;
}

function patchedProps(props, record, passiveKeys) {
	const next = JSON.parse(JSON.stringify(props || {}));
	const missing = [];
	for (const key of passiveKeys) {
		if (!record[key]) continue;
		if (key === 'combat') next.combat = record.combat;
		else next[key] = {...(next[key] || {}), combat: record[key]};
	}
	const actionPaths = [];
	for (const [key, combat] of Object.entries(record.actions || {})) {
		if (!ACTION_KEYS.includes(key)) continue;
		const isObject = (value) => value && typeof value === 'object' && !Array.isArray(value);
		if (isObject(next[key])) {
			next[key] = {...next[key], combat};
			actionPaths.push([`$.${key}.combat`, combat]);
			continue;
		}
		const container = ITEM_CONTAINERS.find((name) => isObject(next[name]) && isObject(next[name][key]));
		if (container) {
			next[container][key] = {...next[container][key], combat};
			actionPaths.push([`$.${container}.${key}.combat`, combat]);
		} else missing.push(key);
	}
	return {next, missing, actionPaths};
}

async function main() {
	const db = await connect();
	const report = [];
	const sql = [
		'-- combat у особенностей и предметов: данные для боя по ходам (scripts/monster-props)',
		'START TRANSACTION;',
	];
	for (const {table, file, passive} of SOURCES) {
		const source = path.join(__dirname, file);
		if (!fs.existsSync(source)) continue;
		const records = JSON.parse(fs.readFileSync(source, 'utf8'));
		const errors = validateAll(records);
		if (errors.length) throw new Error(`${file}: ошибки схемы:\n${errors.slice(0, 30).join('\n')}`);
		const [rows] = await db.query(`SELECT id, props, choose FROM \`${table}\``);
		const byId = new Map(rows.map((r) => [r.id, r]));
		let written = 0;
		for (const [id, record] of Object.entries(records)) {
			const row = byId.get(id);
			if (!row || !record) continue;
			const {next, missing, actionPaths} = patchedProps(row.props, record, passive);
			if (missing.length) report.push(`${table}/${id}: нет действия ${missing.join(', ')} в props`);
			if (record.propsMissing) report.push(`${table}/${id}: ${record.propsMissing}`);
			let choose = row.choose;
			let chooseChanged = false;
			if (record.companionInitiative) {
				setInitiative(next, record.companionInitiative);
				if (choose) {
					choose = JSON.parse(JSON.stringify(choose));
					chooseChanged = setInitiative(choose, record.companionInitiative);
				}
			}
			const propsChanged = !same(row.props, next);
			if (propsChanged) {
				await db.query(`UPDATE \`${table}\` SET props = CAST(? AS JSON) WHERE id = ?`, [
					JSON.stringify(next),
					id,
				]);
			}
			if (chooseChanged) {
				await db.query(`UPDATE \`${table}\` SET choose = CAST(? AS JSON) WHERE id = ?`, [
					JSON.stringify(choose),
					id,
				]);
			}
			const paths = [];
			for (const key of passive) {
				if (!record[key]) continue;
				const target = key === 'combat' ? '$.combat' : `$.${key}.combat`;
				if (key !== 'combat') {
					sql.push(
						`UPDATE \`${table}\` SET props = JSON_SET(COALESCE(props, JSON_OBJECT()), '$.${key}', COALESCE(JSON_EXTRACT(props, '$.${key}'), JSON_OBJECT())) WHERE id = ${quote(id)};`,
					);
				}
				paths.push([target, record[key]]);
			}
			paths.push(...actionPaths);
			for (const [target, value] of paths) {
				sql.push(
					`UPDATE \`${table}\` SET props = JSON_SET(COALESCE(props, JSON_OBJECT()), '${target}', CAST(${quote(JSON.stringify(value))} AS JSON)) WHERE id = ${quote(id)};`,
				);
			}
			if (chooseChanged) {
				sql.push(
					`UPDATE \`${table}\` SET choose = CAST(${quote(JSON.stringify(choose))} AS JSON) WHERE id = ${quote(id)};`,
				);
			}
			if (record.companionInitiative && next.companion) {
				sql.push(
					`UPDATE \`${table}\` SET props = JSON_SET(props, '$.companion.initiative', ${quote(record.companionInitiative)}) WHERE id = ${quote(id)} AND JSON_EXTRACT(props, '$.companion') IS NOT NULL;`,
				);
			}
			if (propsChanged || chooseChanged) written++;
		}
		console.log(`${table}: записано ${written}`);
	}
	sql.push('COMMIT;', '');
	fs.mkdirSync(path.join(__dirname, 'out'), {recursive: true});
	fs.writeFileSync(sqlPath, sql.join('\n'));
	fs.writeFileSync(path.join(__dirname, 'out', 'feature-props-missing.txt'), report.join('\n'));
	await db.end();
	console.log(`замечаний про props: ${report.length} (out/feature-props-missing.txt); SQL: ${sqlPath}`);
}

main().catch((e) => {
	console.error(e.message || e);
	process.exit(1);
});

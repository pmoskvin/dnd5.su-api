// Запись props/choose на дев и в прод-SQL: node apply.js <правки.json> [--dry] [--name тема]
// Формат правок — в SKILL.md. Ключи props сверяются с FeatureProps/ActionProps в types.ts бланка.
const fs = require('fs');
const P = 'D:/IdeaProjects/dnd-api/node_modules/';
require(P + 'dotenv').config({path: 'D:/IdeaProjects/dnd-api/.env', quiet: true});
const mysql = require(P + 'mysql2/promise');

const TYPES = 'D:/IdeaProjects/dnd2/pages/sheets/character/model/types.ts';
const OUT_DIR = 'D:/OneDrive/Рабочий стол/claude';
const TABLES = ['feature', 'item', 'spell', 'feat', 'specie', 'origin', 'supernatural_gift'];
const ITEM_PARTS = ['equipped', 'attuned', 'used', 'use', 'fixedDamage', 'spellScroll', 'tool'];
const SPELL_ONLY = ['dice', 'targets', 'onHit', 'onCaster', 'weaponAttack'];

const args = process.argv.slice(2);
const file = args.find((arg) => !arg.startsWith('--'));
const isDry = args.includes('--dry');
const name = args[args.indexOf('--name') + 1];
if (!file || (!isDry && (!args.includes('--name') || !name))) {
	console.error('node apply.js <правки.json> --dry | --name <тема>');
	process.exit(1);
}

/** ключи типа из types.ts: поля первого уровня внутри `export type Name = {` */
function typeKeys(source, typeName) {
	const start = source.indexOf(`export type ${typeName} = {`);
	if (start < 0) throw new Error(`нет типа ${typeName} в types.ts`);
	let depth = 0;
	const keys = new Set();
	for (const line of source.slice(start).split('\n').slice(1)) {
		const trimmed = line.trim();
		if (depth === 0 && trimmed.startsWith('}')) break;
		const match = depth === 0 && trimmed.match(/^([A-Za-z]+)\??:/);
		if (match) keys.add(match[1]);
		depth += (line.match(/\{/g) || []).length - (line.match(/\}/g) || []).length;
	}
	return keys;
}

const source = fs.readFileSync(TYPES, 'utf8');
const FEATURE_KEYS = typeKeys(source, 'FeatureProps');
const ACTION_KEYS = typeKeys(source, 'ActionProps');
const ACTION_KINDS = ['action', 'attack', 'bonusAction', 'reaction', 'magicAction', 'free', 'afterShortRest'];

const problems = [];
const spellRefs = new Set();
const itemRefs = new Set();

/** известные ключи и ссылки на заклинания; где — путь для сообщения */
function checkProps(props, where, isSpell = false) {
	if (!props || typeof props !== 'object') return;
	for (const [key, value] of Object.entries(props)) {
		if (key === 'levels') {
			for (const [level, levelProps] of Object.entries(value || {}))
				checkProps(levelProps, `${where}.levels.${level}`, isSpell);
			continue;
		}
		if (!FEATURE_KEYS.has(key) && !(isSpell && SPELL_ONLY.includes(key))) {
			problems.push(`${where}: неизвестный ключ «${key}» — переменная выбора? если нет, проверьте types.ts`);
		}
		if (ACTION_KINDS.includes(key) && value) {
			for (const actionKey of Object.keys(value)) {
				if (!ACTION_KEYS.has(actionKey))
					problems.push(`${where}.${key}: неизвестный ключ действия «${actionKey}»`);
			}
			checkProps(value.props, `${where}.${key}.props`);
		}
		if (key === 'spells') for (const spell of value || []) spellRefs.add(spell.spell);
		if (key === 'props' && typeof value === 'object') checkProps(value, `${where}.props`);
	}
}

function checkChoose(choose, where) {
	for (const group of (choose || []).flat()) {
		if (!group?.key) problems.push(`${where}: группа choose без key`);
		for (const option of (group?.options || []).flat()) {
			if (option && typeof option === 'object') {
				checkProps(option.props, `${where}.${group.key}.${option.key}`);
				checkChoose(option.choose, `${where}.${group.key}.${option.key}`);
			}
		}
	}
}

function checkEntity(table, id, change) {
	const isItem = table === 'item';
	for (const mode of ['props', 'merge']) {
		const value = change[mode];
		if (!value) continue;
		const where = `${table}.${id}${mode === 'merge' ? '.merge' : ''}`;
		if (isItem) {
			for (const part of Object.keys(value)) {
				if (!ITEM_PARTS.includes(part))
					problems.push(`${where}: у предмета props делятся на ${ITEM_PARTS.join(', ')}, а не «${part}»`);
				else if (part !== 'fixedDamage' && part !== 'use' && part !== 'spellScroll' && part !== 'tool')
					checkProps(value[part], `${where}.${part}`);
			}
		} else checkProps(value, where, table === 'spell');
	}
	if (change.choose) checkChoose(change.choose, `${table}.${id}.choose`);
	if (change.baseItemId) itemRefs.add(change.baseItemId);
}

(async () => {
	const edits = JSON.parse(fs.readFileSync(file, 'utf8'));
	const env = process.env;
	const db = await mysql.createConnection({
		host: env.DB_HOST,
		user: env.DB_USERNAME,
		password: env.DB_PASSWORD,
		database: env.DB_NAME,
	});
	const query = (sql, params) => db.query(sql, params).then((result) => result[0]);
	const json = (value) => `CAST(${db.escape(JSON.stringify(value))} AS JSON)`;
	const dev = [];
	const prod = [];

	for (const table of TABLES) {
		const entries = Object.entries(edits[table] || {});
		if (!entries.length) continue;
		const found = new Set(
			(await query(`SELECT id FROM ${table} WHERE id IN (?)`, [entries.map(([id]) => id)])).map((row) => row.id),
		);
		for (const [id, change] of entries) {
			if (!found.has(id)) problems.push(`нет ${table} ${id}`);
			checkEntity(table, id, change);
			const set = [];
			const guard = [];
			if (change.props) {
				set.push(`props = ${json(change.props)}`);
				guard.push('(props IS NULL OR JSON_LENGTH(props) = 0)');
			}
			if (change.merge)
				set.push(`props = JSON_MERGE_PATCH(COALESCE(props, JSON_OBJECT()), ${json(change.merge)})`);
			if ('choose' in change) set.push(`choose = ${change.choose ? json(change.choose) : 'NULL'}`);
			if ('baseItemId' in change) {
				set.push(`baseItemId = ${change.baseItemId ? db.escape(change.baseItemId) : 'NULL'}`);
				if (change.baseItemId) guard.push('baseItemId IS NULL');
			}
			if (change.guard) guard.push(`(${change.guard})`);
			if (!set.length) continue;
			const base = `UPDATE ${table} SET ${set.join(', ')} WHERE id = ${db.escape(id)}`;
			dev.push(base + ';');
			prod.push(base + (guard.length ? ' AND ' + guard.join(' AND ') : '') + ';');
		}
	}
	for (const [table, id, column, path, value, guard] of edits.patch || []) {
		if (!TABLES.includes(table) || !['props', 'choose'].includes(column))
			problems.push(`patch ${table}.${id}: таблица или колонка не та`);
		if (value && typeof value === 'object' && !Array.isArray(value) && column === 'props')
			checkProps(value, `patch ${table}.${id}${path}`);
		const expression =
			value === null ? `JSON_REMOVE(${column}, '${path}')` : `JSON_SET(${column}, '${path}', ${json(value)})`;
		const sql = `UPDATE ${table} SET ${column} = ${expression} WHERE id = ${db.escape(id)}${guard ? ' AND ' + guard : ''};`;
		dev.push(sql);
		prod.push(sql);
	}

	if (spellRefs.size) {
		const known = new Set(
			(await query('SELECT id FROM spell WHERE id IN (?)', [[...spellRefs]])).map((row) => row.id),
		);
		for (const spell of spellRefs) if (!known.has(spell)) problems.push(`нет заклинания ${spell}`);
	}
	if (itemRefs.size) {
		const known = new Set(
			(await query('SELECT id FROM item WHERE id IN (?)', [[...itemRefs]])).map((row) => row.id),
		);
		for (const item of itemRefs) if (!known.has(item)) problems.push(`нет предмета-основы ${item}`);
	}

	if (problems.length) {
		console.log('Проблемы:\n- ' + problems.join('\n- '));
		if (!isDry) {
			console.log('Ничего не записано: исправьте правки или проверьте с --dry.');
			process.exitCode = 1;
			await db.end();
			return;
		}
	}
	if (isDry) {
		console.log(`dry: ${dev.length} запросов${problems.length ? '' : ', проблем нет'}`);
		await db.end();
		return;
	}

	let changed = 0;
	for (const sql of dev) {
		const result = await query(sql);
		changed += result.affectedRows;
		if (!result.affectedRows) console.log('не изменено:', sql.slice(0, 120));
	}
	const date = new Date().toISOString().slice(0, 10);
	const out = `${OUT_DIR}/dnd-prod-${date}-${name}.sql`;
	const header = `-- dnd5.su, прод: props/choose (${name}), подготовлено скиллом dnd-props.\n-- Условия в WHERE не дают перезаписать уже заполненное на проде.\n\n`;
	fs.appendFileSync(out, (fs.existsSync(out) ? '\n' : header) + prod.join('\n') + '\n');
	console.log(`дев: изменено строк ${changed} из ${dev.length}; прод: ${out}`);
	await db.end();
})().catch((error) => {
	console.error(error.message);
	process.exit(1);
});

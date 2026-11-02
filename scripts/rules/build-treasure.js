const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {flattenTags} = require('../book/tags');
const {clean} = require('./entries');

/**
 * Таблицы сокровищ DMG 2024 → random_table (category treasure): самоцветы и предметы искусства по ценности,
 * случайные магические предметы по темам и редкости, редкость по уровням, личные сокровища и клады.
 * Строки — из книги 5etools (бросок и ссылка на предмет) и переведённого дерева book-ru.json (подписи).
 * Предмет из {@item Name|XDMG} ищется в базе по originalTitle и становится ссылкой с названием сайта.
 * Без --apply пишет out/treasure.json и список предметов, которых нет в базе; с --apply — заменяет таблицы раздела.
 */
const WORK = 'D:/OneDrive/Папка 1 прогон/правила/dmg2024';
const OUT = path.join(WORK, 'out');
const BOOK = 'XDMG';
const apply = process.argv.includes('--apply');

const THEMES = {Arcana: 'arcana', Armaments: 'armaments', Implements: 'implements', Relics: 'relics'};
const THEME_RU = {arcana: 'Магия', armaments: 'Вооружение', implements: 'Инвентарь', relics: 'Реликвии'};
const RARITIES = {Common: 'common', Uncommon: 'uncommon', Rare: 'rare', 'Very Rare': 'very-rare', Legendary: 'legendary'};
const RARITY_RU = {common: 'обычные', uncommon: 'необычные', rare: 'редкие', 'very-rare': 'крайне редкие', legendary: 'легендарные'};

const tablesOf = (entries, found = []) => {
	for (const entry of [].concat(entries || [])) {
		if (!entry || typeof entry !== 'object') continue;
		if (entry.type === 'table') found.push(entry);
		if (entry.entries) tablesOf(entry.entries, found);
	}
	return found;
};

/** «01–54», «92–00», «5», «—» → [min, max]; 00 у d100 — это 100 */
function range(text) {
	const value = String(text).trim();
	if (!value || value === '—') return null;
	const parts = value.split(/[–-]/).map((n) => (/^0+$/.test(n.trim()) ? 100 : Number(n.trim())));
	return [parts[0], parts[parts.length - 1]];
}

async function main() {
	const db = await mysql.createConnection({host: process.env.DB_HOST, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME});
	const [items] = await db.query('SELECT id, title, originalTitle, rarity FROM item');
	// «Plate Armor of Etherealness (*)» — пометка разновидности в названии не мешает поиску
	const strip = (text) => String(text).replace(/\s*\(\*\)$/, '');
	const byEnglish = new Map(items.map((item) => [strip(item.originalTitle).toLowerCase(), {...item, title: strip(item.title)}]));
	const missing = new Set();

	/** ячейка: предмет из разметки 5etools → ссылка с названием сайта, пояснение в скобках — из перевода */
	function cell(en, ru) {
		const tag = String(en).match(/^\{@item ([^|}]+)(?:\|[^|}]*)?(?:\|([^}]*))?\}(.*)$/);
		const text = clean(ru);
		if (!tag) return text;
		const item = byEnglish.get(tag[1].toLowerCase());
		if (!item) {
			missing.add(tag[1]);
			return text;
		}
		const kind = item.rarity && item.rarity !== 'N' ? 'magic-item' : 'item';
		const tail = tag[3].trim() ? text.match(/\s*\([^()]*\)\s*$/)?.[0]?.trim() || '' : '';
		return `{@${kind} ${item.id}, ${item.title}}${tail ? ` ${tail}` : ''}`;
	}

	const enChapter = JSON.parse(fs.readFileSync(path.join(WORK, '5etools/book-xdmg.json'), 'utf8')).bookData[0].data;
	const ruChapter = JSON.parse(fs.readFileSync(path.join(WORK, 'book-ru.json'), 'utf8'));
	const pairs = [];
	for (const index of [3, 6]) {
		const en = tablesOf(enChapter[index].entries);
		const ru = tablesOf(ruChapter[index].entries);
		if (en.length !== ru.length) throw new Error(`глава ${index + 1}: таблиц ${en.length} и ${ru.length}`);
		en.forEach((table, i) => pairs.push({en: table, ru: ru[i]}));
	}
	const byCaption = (caption) => {
		const pair = pairs.find((p) => p.en.caption === caption);
		if (!pair) throw new Error(`нет таблицы ${caption}`);
		return pair;
	};

	/** таблица с броском в первой колонке */
	function rolled({en, ru}, extra) {
		const labels = (ru.colLabels || []).map((label) => clean(flattenTags(typeof label === 'string' ? label : label.entry || '')));
		return {
			dice: labels[0] || null,
			columns: labels.slice(1),
			rows: en.rows.map((row, i) => {
				const [min, max] = range(flattenTags(row[0]));
				return {min, max, cells: row.slice(1).map((value, k) => cell(value, ru.rows[i][k + 1]))};
			}),
			source: [{book: BOOK, page: en.page || null}].filter((s) => s.page),
			...extra,
		};
	}

	const tables = [];
	let order = 0;
	const push = (table) => tables.push({category: 'treasure', sortOrder: ++order, description: null, params: null, ...table});

	// клады и личные сокровища: подписи колонок, без броска
	for (const [id, caption, title, en] of [
		['treasure-hoard', 'Random Treasure Hoard', 'Случайные груды сокровищ', 'Random Treasure Hoard'],
		['individual-treasure', 'Random Individual Treasure', 'Случайные личные сокровища', 'Random Individual Treasure'],
	]) {
		const {en: table, ru} = byCaption(caption);
		push({
			id,
			title,
			originalTitle: en,
			group: 'hoard',
			dice: null,
			columns: ru.colLabels.map((label) => clean(flattenTags(label))),
			rows: table.rows.map((row, i) => ({min: i + 1, max: i + 1, cells: row.map((value, k) => clean(flattenTags(ru.rows[i][k])))})),
			source: [{book: BOOK, page: 120}],
		});
	}

	// редкость по уровням: колонка на каждую ступень уровней
	{
		const {en: table, ru} = byCaption('Magic Item Rarities');
		push({
			id: 'magic-item-rarity',
			title: 'Редкость магических предметов',
			originalTitle: 'Magic Item Rarities',
			group: 'rarity',
			dice: '1d100',
			columns: ru.colLabelRows[1].map((label) => clean(flattenTags(label))),
			rows: table.rows.map((row, i) => ({min: i + 1, max: i + 1, cells: row.map((value, k) => clean(flattenTags(ru.rows[i][k])))})),
			source: [{book: BOOK, page: 218}],
		});
	}

	for (const value of [10, 50, 100, 500, 1000, 5000]) {
		const caption = `${value.toLocaleString('en-US')} GP Gemstones`;
		push({id: `gemstones-${value}`, title: `Самоцветы за ${value.toLocaleString('ru-RU')} ЗМ`, originalTitle: caption, group: 'gemstones', ...rolled(byCaption(caption), {params: {value}})});
	}
	for (const value of [25, 250, 750, 2500, 7500]) {
		const caption = `${value.toLocaleString('en-US')} GP Art Objects`;
		push({id: `art-objects-${value}`, title: `Предметы искусства за ${value.toLocaleString('ru-RU')} ЗМ`, originalTitle: caption, group: 'art-objects', ...rolled(byCaption(caption), {params: {value}})});
	}
	for (const [themeEn, theme] of Object.entries(THEMES)) {
		for (const [rarityEn, rarity] of Object.entries(RARITIES)) {
			const caption = `${themeEn} - ${rarityEn}`;
			const title = `${THEME_RU[theme]}: ${RARITY_RU[rarity]} предметы`;
			push({id: `${theme}-${rarity}`, title, originalTitle: caption, group: 'magic-items', ...rolled(byCaption(caption), {params: {theme, rarity}})});
		}
	}
	for (const table of tables) for (const row of table.rows) row.cells = row.cells.map((c) => c.replace(/\s+/g, ' ').trim());
	// у таблиц 5etools нет страниц — страница раздела книги
	const PAGES = {gemstones: 214, 'art-objects': 215, arcana: 326, armaments: 328, implements: 329, relics: 330};
	for (const table of tables) {
		const page = PAGES[table.group] || PAGES[table.params?.theme];
		if (!table.source?.length) table.source = [{book: BOOK, page: page || null}];
	}

	fs.mkdirSync(OUT, {recursive: true});
	fs.writeFileSync(path.join(OUT, 'treasure.json'), JSON.stringify(tables, null, '\t'));
	console.log(`таблиц: ${tables.length}; предметов нет в базе: ${missing.size ? [...missing].join(', ') : 'нет'}`);

	if (apply) {
		await db.query("DELETE FROM random_table WHERE category = 'treasure'");
		for (const t of tables) {
			await db.query(
				'INSERT INTO random_table (id, title, originalTitle, category, `group`, dice, columns, `rows`, params, description, sortOrder, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
				[t.id, t.title, t.originalTitle, t.category, t.group, t.dice, t.columns.join(','), JSON.stringify(t.rows), t.params ? JSON.stringify(t.params) : null, t.description, t.sortOrder, JSON.stringify(t.source)],
			);
		}
		console.log(`в базе: ${tables.length} таблиц`);
	}
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

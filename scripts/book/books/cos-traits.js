/**
 * Разметка блоков параметров по образцу XMM: кости, состояния, ПЗ, размеры, заклинания и структура свойств.
 *
 * Для книги «Проклятие Страда» свойства собираются заново из блоков вёрстки: при сборке абзацы слипались,
 * а легендарные действия терялись. У чудовищ BGDIA и WDH структура верная, им только добавляются ссылки.
 * Логово Страда заводится записью monster_lair, как у чудовищ XMM.
 *
 *   node scripts/book/books/cos-traits.js <файл.sql>            # отчёт и SQL
 *   node scripts/book/books/cos-traits.js <файл.sql> --apply    # ещё и запись в базу разработки
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {loadBook} = require('../config');
const {loadDictionary} = require('../markup-dictionary');
const {markupText, buildIndex} = require('../markup');

const book = loadBook('cos');
const STRAHD = 'strahd-von-zarovich';
const LAIR = 'strahd-lair';
const TREE = 'tree-blight-cos';
const LEGACY_TREE = 'legacy-tree-blight';

const plain = (text) => String(text || '').replace(/[\s ​]+/g, ' ').trim();
const uuid = (...parts) => {
	const hash = crypto.createHash('sha1').update(parts.join('|')).digest('hex');
	return [hash.slice(0, 8), hash.slice(8, 12), '5' + hash.slice(13, 16), '8' + hash.slice(17, 20), hash.slice(20, 32)].join('-');
};

/** в книге у действий логова нет названий, а сайт рисует название перед текстом */
const LAIR_TITLES = ['Сквозь стены', 'Двери и окна', 'Разгневанный дух', 'Похищенная тень'];

const SECTION_TYPES = {действия: 'Action', 'ответные действия': 'Reaction', 'легендарные действия': 'LegendaryAction'};

/** ссылки, которых нет в тексте книги: слова совпали со словарём случайно */
const DENY = [/^\{@\S+ dao, /, /^\{@spell prestidigitation, Фокусы\}/, /^\{@term (weapon-attack|reach)\b/];

/** ссылки из блоков XMM, которые в книгах 2014 года пропущены; словоформы взяты оттуда же и дополнены мужским родом */
const WORDS = [
	['condition grapple', 'захвачена захвачен захвачено захвачены захваченное захваченная захваченным захваченной захваченного захват захвата захватить'],
	['condition prone', 'распластывается распластанным распластанной распластанными распластанная распластанное'],
	['condition restrained', 'обездвижена обездвижен обездвижено обездвижены обездвиженной обездвиженным обездвиженное обездвиженная'],
	['condition poisoned', 'отравлена отравлен отравлено отравлены отравленной отравленным отравленная'],
	['condition incapacitated', 'выведен из строя|выведена из строя|выведено из строя|выведены из строя|выведенного из строя|выведенным из строя'],
	['condition frightened', 'испугана испуган испугано испуганы испуганной испуганным'],
	['condition charmed', 'обворожена обворожён обворожено обворожены обворождённая обворожённое обворожённая обворожённым'],
	['condition paralyzed', 'парализована парализован парализовано парализованы'],
	['condition blinded', 'ослеплена ослеплён ослеплено ослеплены'],
	['condition stunned', 'ошеломлена ошеломлён'],
	['condition deafened', 'оглушена оглушён оглушено оглушены'],
	['condition unconscious', 'без сознания|без чувств'],
	['rule hp', 'ПЗ'],
	['rule ac', 'КБ'],
	['rule advantage', 'преимущество преимуществом преимущества'],
	['rule disadvantage', 'помеху помеха помехой'],
	['rule speed', 'скорости скорость'],
	['rule spell-components', 'компоненты реагенты'],
	['rule cone', 'конусе'],
	['rule climbing', 'лазать'],
	['rule difficult-terrain', 'пересечённой местностью|пересечённой местности'],
	['rule unoccupied-space', 'незанятое пространство|незанятом пространстве|незанятых пространствах'],
	['rule long-rest', 'долгого отдыха|долгий отдых'],
	['rule short-rest', 'короткого отдыха|короткий отдых'],
	['rule dim-light', 'тусклый свет|тусклого света'],
	['rule bright-light', 'яркий свет|яркого света'],
	['action opportunity-attacks', 'внеочередные атаки|внеочередную атаку|внеочередных атак'],
	['action bonus-action', 'бонусное действие|бонусным действием|бонусного действия'],
	['action reaction', 'ответное действие|ответным действием'],
	['creatureType humanoid', 'гуманоида гуманоид гуманоидов гуманоиды'],
	['creatureType undead', 'нежити нежить'],
];
const LETTER = 'А-Яа-яЁё';
const WORD_RULES = WORDS.flatMap(([tag, list]) =>
	(list.includes('|') ? list.split('|') : list.split(' ')).map((word) => [tag, new RegExp(`(?<![${LETTER}{@])(${word.replace(/ /g, '[\\s\\u00a0]+')})(?![${LETTER}])`, 'gi')]),
);
const SIZE = /(?<![А-Яа-яЁё])(маленького|небольшого|среднего|крупного|огромного|исполинского)(?=[\s ]+размера)|(?<=больше[\s ]+)(маленького|небольшого|среднего|крупного|огромного)(?![А-Яа-яЁё])/gi;
const SIZE_ID = {маленького: 'tiny', небольшого: 'small', среднего: 'medium', крупного: 'large', огромного: 'huge', исполинского: 'gargantuan'};

/** правит только текст вне готовых ссылок */
function outside(text, change) {
	return text.split(/(\{@[^}]*\})/).map((part) => (part.startsWith('{@') ? part : change(part))).join('');
}

const formula = (text) => text.replace(/\s*[+−–—-]\s*/g, (sign) => (sign.includes('+') ? ' + ' : ' - '));

function addLinks(text, self) {
	let result = text;
	for (const [tag, rule] of WORD_RULES) {
		const [kind, id] = tag.split(' ');
		if (kind === 'creatureType' && self && id === 'undead') continue;
		result = outside(result, (part) => part.replace(rule, (word) => `{@${kind} ${id}, ${word}}`));
	}
	result = outside(result, (part) => part.replace(SIZE, (word) => `{@size ${SIZE_ID[word.toLowerCase()]}, ${word}}`));
	result = outside(result, (part) =>
		part.replace(/([+−-]\d+)(?=[\s\u00a0]+к[\s\u00a0]+броску)/g, (bonus) => `{@dice 1d20 ${bonus.startsWith('+') ? '+' : '-'} ${bonus.slice(1)}, ${bonus}}`),
	);
	result = outside(result, (part) => part.replace(/(\d+)\s*\((\d+d\d+(?:\s*[+−–—-]\s*\d+)?)\)/g, (match, _, dice) => `{@dice ${formula(dice)}, ${match}}`));
	return outside(result, (part) => part.replace(/(?<![\w(])(\d+d\d+)(?![\w)])/g, (dice) => `{@dice ${dice}, ${dice}}`));
}

function cleanMarkup(text) {
	return text
		.replace(/\{@term ([a-z-]+), ([^}]*)\}/g, (link, id, phrase) => (/^(weapon-attack|reach|spell-attack)$/.test(id) ? phrase : `{@rule ${id}, ${phrase}}`))
		.replace(/\{@[^}]*\}/g, (link) => (DENY.some((rule) => rule.test(link)) ? link.replace(/^\{@\S+ [^,]+, ([^}]*)\}$/, '$1') : link))
		.replace(/(?<![\w*])\*([^*\n]+)\*(?![\w*])/g, '$1')
		.replace(/(?<![\wА-Яа-яЁё])_([^_\n]+)_(?![\wА-Яа-яЁё])/g, '$1');
}

const SPELL_LINE = /^(Фокусы|\d-й круг|\d+ в день)/;

function spellsOf(line) {
	return [...line.matchAll(/\{@spell ([^,}]+),/g)].map((found) => ({id: found[1]}));
}

/** свойства блока вёрстки: абзацы, вложенные пункты и списки заклинаний по образцу */
function blockFeatures(block, mark, old) {
	const features = [];
	for (const section of block.sections) {
		const type = SECTION_TYPES[plain(section.name).toLowerCase()] || 'Feature';
		let current = null;
		const open = (title) => {
			current = {type, title: plain(title), lines: [], spells: [], items: []};
			features.push(current);
		};
		for (const entry of section.entries) {
			if (typeof entry !== 'string') {
				open(entry.name);
				current.lines.push(mark(entry.entry));
				continue;
			}
			const line = plain(entry);
			if (type === 'LegendaryAction') {
				const head = line.match(/^\*([^*]+?)\.\*\s*(.*)$/);
				// вступление легендарных действий сайт рисует сам
				if (!head) continue;
				open(head[1]);
				current.lines.push(mark(head[2]));
				continue;
			}
			if (SPELL_LINE.test(line.replace(/[_*]/g, ''))) {
				const marked = mark(line).replace(/[;.]\s*$/, '');
				const [label, ...rest] = marked.split(':');
				current.spells.push({label: label.trim(), list: rest.join(':').trim().replace(/[;.]$/, '')});
				continue;
			}
			const sub = line.match(/^[*_]([^*_]+[.:])[*_]\s*(.*)$/);
			if (sub) {
				current.lines.push(`*${sub[1]}* ${mark(sub[2])}`);
				current.items.push(current.lines.length - 1);
				continue;
			}
			current.lines.push(mark(line));
		}
	}
	return features.map((feature) => {
		const row = {type: feature.type, title: feature.title, availSpells: null};
		const known = old.find((item) => plain(item.title) === feature.title && item.type === feature.type);
		row.actionType = known ? known.actionType : feature.type === 'LegendaryAction' ? null : null;
		row.originalTitle = known ? known.originalTitle : null;
		row.originalDescription = known ? known.originalDescription : null;
		const innate = feature.spells.length && feature.spells.every((line) => /в день/.test(line.label));
		if (innate) {
			row.availSpells = feature.spells.map((line) => {
				const spells = spellsOf(line.list);
				return {slots: line.label.match(/\d+/)[0], isEach: spells.length > 1, spells};
			});
		}
		const lines = [];
		feature.lines.forEach((line, index) => {
			const item = feature.items.includes(index);
			const previous = feature.items.includes(index - 1);
			if (item && !previous) lines.push(`[indent]${line}`);
			else lines.push(line);
			if (item && !feature.items.includes(index + 1)) lines[lines.length - 1] += '[/indent]';
		});
		let description = lines.join('\n');
		if (feature.spells.length && !innate) {
			description += `[indent]${feature.spells.map((line) => `*${line.label}:* ${line.list}`).join('\n')}[/indent]`;
		}
		row.description = description
			.replace(/заклинания волшебника:/, 'заклинания {@class wizard, волшебника}:')
			.replace(/заклинания жреца:/, 'заклинания {@class cleric, жреца}:');
		return row;
	});
}

const hex = (value) => {
	if (value === null || value === undefined) return 'NULL';
	const text = typeof value === 'string' ? value : JSON.stringify(value);
	return text === '' ? "''" : `CONVERT(0x${Buffer.from(text, 'utf8').toString('hex')} USING utf8mb4)`;
};

async function main() {
	const out = process.argv[2];
	const apply = process.argv.includes('--apply');
	const db = await mysql.createConnection({host: process.env.DB_HOST, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME, charset: 'utf8mb4', multipleStatements: true});

	const entries = await loadDictionary();
	const counters = new Map();
	const dictionaries = {
		bold: buildIndex(entries.filter((entry) => entry.kind === 'monster')),
		italic: buildIndex(entries.filter((entry) => entry.kind === 'spell' || entry.kind === 'magic-item')),
		plain: buildIndex([], {plain: true}),
	};
	const markFor = (id) => (text) => {
		const base = cleanMarkup(markupText(plain(text), dictionaries, counters)).replace('{@monster bat, летучих мышей}', '{@monster swarm-of-bats, летучих мышей}');
		const unselfed = base.replace(new RegExp(`\\{@\\S+ ${id}, ([^}]*)\\}`, 'g'), '$1');
		return addLinks(unselfed, id);
	};

	const chapters = JSON.parse(fs.readFileSync(book.ruFile, 'utf8'));
	const blocks = [];
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (node.type === 'statblock' && node.name) blocks.push(node);
		for (const key of Object.keys(node)) if (typeof node[key] === 'object') walk(node[key]);
	})(chapters.map((chapter) => chapter.content));
	const monsters = JSON.parse(fs.readFileSync(path.join(book.out, 'monsters.json'), 'utf8'));

	const sql = ['-- Блоки параметров по образцу XMM: CoS заново, у BGDIA и WDH добавлены ссылки; логово Страда', 'SET NAMES utf8mb4;', ''];
	const columns = ['id', 'monsterId', 'title', 'originalTitle', 'description', 'originalDescription', 'type', 'actionType', 'availSpells'];
	const legacyColumns = ['id', 'monsterId', 'title', 'originalTitle', 'description', 'originalDescription', 'type', 'actionType', 'availSpells', '`order`'];
	const report = [];

	for (const block of blocks) {
		const monster = monsters.find((item) => plain(item.title) === plain(block.name));
		const rows = blockFeatures(block, markFor(monster.id), monster.features);
		report.push([monster.id, rows]);
		const legacy = monster.id === TREE;
		const id = legacy ? LEGACY_TREE : monster.id;
		const table = legacy ? 'legacy_monster_trait' : 'monster_trait';
		sql.push(`DELETE FROM ${table} WHERE monsterId = '${id}';`);
		rows.forEach((row, index) => {
			const values = [uuid(id, row.type, String(index), row.title), id, row.title, row.originalTitle, row.description, row.originalDescription, row.type, row.actionType, row.availSpells];
			if (legacy) values.push(index);
			sql.push(`INSERT INTO ${table} (${(legacy ? legacyColumns : columns).join(', ')}) VALUES (${values.map((value) => (typeof value === 'number' ? value : hex(value))).join(', ')});`);
		});
		if (rows.some((row) => row.type === 'LegendaryAction')) sql.push(`UPDATE monster SET legendaryActionsCount = 3 WHERE id = '${id}';`);
	}

	// логово Страда: вступление и эффекты из раздела «Действия логова»
	const mark = markFor(STRAHD);
	const [[chapter]] = await db.query("SELECT content FROM book_chapter WHERE id = 'CoS-22'");
	const content = typeof chapter.content === 'string' ? JSON.parse(chapter.content) : chapter.content;
	const lair = content.paragraphs.find((paragraph) => paragraph.id === 'deystviya-logova');
	const lines = lair.text.split('\n').filter((line) => !line.startsWith('['));
	const intro = lines.filter((line) => !line.startsWith('{@') && !line.startsWith('* ')).map((line) => addLinks(line, STRAHD));
	const effects = lines.filter((line) => line.startsWith('* ')).map((line) => addLinks(line.slice(2), STRAHD));
	sql.push(`INSERT INTO monster_lair (id, title, description) VALUES ('${LAIR}', ${hex('Логово Страда')}, ${hex([...intro, '{@currentLairsEffects}'].join('\n'))})`, 'ON DUPLICATE KEY UPDATE title = VALUES(title), description = VALUES(description);');
	sql.push(`DELETE FROM monster_trait WHERE monsterLairId = '${LAIR}';`);
	effects.forEach((effect, index) => {
		sql.push(`INSERT INTO monster_trait (id, monsterLairId, title, description, type) VALUES ('${uuid(LAIR, String(index))}', '${LAIR}', ${hex(LAIR_TITLES[index])}, ${hex(effect)}, 'Lair');`);
	});
	sql.push(`UPDATE monster SET monsterLairId = '${LAIR}', shortTitle = ${hex('Страд')} WHERE id = '${STRAHD}';`);

	// описание Страда без раздела логова; у остальных — ссылки из markup-entities
	for (const monster of monsters) {
		const id = monster.id === TREE ? LEGACY_TREE : monster.id;
		const table = monster.id === TREE ? 'legacy_monster' : 'monster';
		let description = (monster.description || '')
			.split('\n')
			.map((line) => (line.startsWith('[') || line.startsWith('|') || line.startsWith('#') ? line : markupText(line, dictionaries, counters)));
		const from = description.findIndex((line) => line === '##### Действия логова');
		if (monster.id === STRAHD && from >= 0) description = description.slice(0, from);
		sql.push(`UPDATE ${table} SET description = ${hex(description.join('\n').replace(new RegExp(`\\{@\\S+ ${monster.id}, ([^}]*)\\}`, 'g'), '$1'))} WHERE id = '${id}';`);
	}

	// BGDIA и WDH: только добавить ссылки, текст не меняется
	const changed = [];
	const [traits] = await db.query("SELECT t.id, t.monsterId, t.type, t.title, t.description FROM monster_trait t JOIN monster m ON m.id = t.monsterId WHERE JSON_SEARCH(m.source, 'one', 'WDH') IS NOT NULL OR JSON_SEARCH(m.source, 'one', 'BGDIA') IS NOT NULL");
	for (const trait of traits) {
		const next = addLinks(trait.description || '', trait.monsterId);
		if (next === trait.description) continue;
		changed.push(trait);
		sql.push(`UPDATE monster_trait SET description = ${hex(next)} WHERE monsterId = '${trait.monsterId}' AND type = '${trait.type}' AND title = ${hex(trait.title)};`);
	}

	fs.writeFileSync(out, sql.join('\n') + '\n', 'utf8');
	console.log(report.map(([id, rows]) => `${id}: ${rows.length}`).join(', '));
	console.log('BGDIA и WDH, свойств со ссылками:', changed.length, 'из', traits.length, '; логово, эффектов:', effects.length);
	if (apply) await db.query(sql.join('\n'));
	await db.end();
	return report;
}

main()
	.then((report) => {
		const strahd = report.find(([id]) => id === STRAHD)[1];
		for (const row of strahd) if (/Заклин|Слабост|Перемещ|Безоруж/.test(row.title)) console.log(`[${row.type}] ${row.title}: ${row.description.slice(0, 520)}`);
	})
	.catch((error) => {
		console.error(error);
		process.exitCode = 1;
	});

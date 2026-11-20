const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

/** навыки, размеры и типы существ ведут в глоссарий и id в разметке не разбирают */
const SKILLS = {
	Акробатика: 'acrobatics',
	'Анализ': 'investigation',
	'Атлетика': 'athletics',
	'Внимание': 'perception',
	'Выживание': 'survival',
	'Выступление': 'performance',
	'Запугивание': 'intimidation',
	'История': 'history',
	'Ловкость рук': 'sleight-of-hand',
	'Магия': 'arcana',
	'Медицина': 'medicine',
	'Обман': 'deception',
	'Природа': 'nature',
	'Проницательность': 'insight',
	'Религия': 'religion',
	'Скрытность': 'stealth',
	'Убеждение': 'persuasion',
	'Уход за животными': 'animal-handling',
};

const SIZES = {
	Крошечный: 'tiny',
	Маленький: 'small',
	Средний: 'medium',
	Крупный: 'large',
	Огромный: 'huge',
	Громадный: 'gargantuan',
};

const CREATURE_TYPES = {
	Аберрация: 'aberration',
	Зверь: 'beast',
	Гуманоид: 'humanoid',
	Дракон: 'dragon',
	Исчадие: 'fiend',
	Конструкт: 'construct',
	Небожитель: 'celestial',
	Нежить: 'undead',
	Растение: 'plant',
	Слизь: 'ooze',
	Фея: 'fey',
	Чудище: 'monstrosity',
	Элементаль: 'elemental',
	Великан: 'giant',
};

const EXTRA_CONDITIONS = new Set(['bloodied', 'surprise', 'stable']);
const EXTRA_ACTIONS = new Set(['bonus-action', 'reaction', 'opportunity-attacks']);

function ruleKind(id, parentId) {
	if (parentId === 'condition' || EXTRA_CONDITIONS.has(id)) return 'condition';
	if (parentId === 'action' || EXTRA_ACTIONS.has(id)) return 'action';
	return 'rule';
}

/** обычное снаряжение, у которого бывают бонусы: «+1 длинный меч» — это «Оружие +1» из базы */
function gearOf(row) {
	if (row.type === 'W') return row.subType === 'A' ? 'ammunition' : 'weapon';
	if (row.type === 'ARM') return row.subType === 'S' ? 'shield' : 'armor';
	return null;
}

function titles(row) {
	const list = [
		row.title,
		...(Array.isArray(row.alternativeTitles) ? row.alternativeTitles : []),
		...(Array.isArray(row.legacyTitles) ? row.legacyTitles : []),
	];
	return list.filter((title) => typeof title === 'string' && title.trim());
}

async function loadDictionary() {
	const connection = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});

	const entries = [];
	const add = (kind, id, list, originalTitle, gear) => {
		for (const title of list) entries.push({kind, id, title, originalTitle, gear});
	};

	const [spells] = await connection.query('SELECT id, title, originalTitle, alternativeTitles FROM spell');
	for (const row of spells) add('spell', row.id, titles(row), row.originalTitle);

	const [items] = await connection.query('SELECT id, title, originalTitle, alternativeTitles, rarity, type, subType FROM item');
	for (const row of items) {
		const magic = row.rarity && row.rarity !== 'N';
		add(magic ? 'magic-item' : 'item', row.id, titles(row), row.originalTitle, magic ? null : gearOf(row));
	}

	const [monsters] = await connection.query('SELECT id, title, originalTitle, alternativeTitles, legacyTitles FROM monster');
	for (const row of monsters) add('monster', row.id, titles(row), row.originalTitle);

	const [feats] = await connection.query('SELECT id, title, originalTitle, alternativeTitles FROM feat');
	for (const row of feats) add('feat', row.id, titles(row), row.originalTitle);

	const [rules] = await connection.query('SELECT id, parentId FROM rule');
	const parents = new Map(rules.map((row) => [row.id, row.parentId]));
	const [glossary] = await connection.query('SELECT id, title, originalTitle, alternativeTitles FROM glossary_item');
	for (const row of glossary) {
		if (!parents.has(row.id)) continue;
		const loose = EXTRA_ACTIONS.has(row.id);
		for (const title of titles(row)) {
			entries.push({kind: ruleKind(row.id, parents.get(row.id)), id: row.id, title, originalTitle: row.originalTitle, loose});
		}
	}

	await connection.end();

	for (const [title, id] of Object.entries(SKILLS)) entries.push({kind: 'skill', id, title});
	for (const [title, id] of Object.entries(SIZES)) entries.push({kind: 'size', id, title});
	for (const [title, id] of Object.entries(CREATURE_TYPES)) entries.push({kind: 'creatureType', id, title});

	return entries;
}

module.exports = {loadDictionary, ruleKind, SKILLS, SIZES, CREATURE_TYPES};

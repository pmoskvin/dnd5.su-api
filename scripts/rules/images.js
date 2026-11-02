const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');
const {WORK} = require('./sections');

const sharp = require(process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp');

const SOURCE = 'D:/OneDrive/Документы/Книги D&D/phb 2024/i';
const TARGET = 'D:/IdeaProjects/dnd2-images/rules';
const SIZES = [200, 400, 900];

/**
 * Иллюстрации «Книги игрока» в статьях правил. at — куда встаёт картинка: top — после первого абзаца,
 * end — в конец, иначе строка заголовка, под которым она стоит.
 */
const IMAGES = [
	{rule: 'playing-the-game', file: '1/01-013.opening-art.png', at: 'top', author: 'Антонио Хосе Манзанедо', caption: 'Во время своих приключений герои Саги о Копье братья Карамон и Рейстлин Маджере и их сестра Китиара ут-Матар испытывают на себе гнев виверны.'},
	{rule: 'dice', file: '1/01-002.dice.png', at: '## Обозначение костей', author: 'Алехандро Пачеко', caption: 'Слева направо: D4, D6, D8, D10 (десять), D10 (сто), D12, D20.'},
	{rule: 'd20-test', file: '1/01-003.d20-test.png', at: 'top', author: 'Джон Грелло', caption: 'Тест D20 может привести к впечатляющему успеху, достижению цели или катастрофе.'},
	{rule: 'advantage', file: '1/01-004.advantage-disadvantage.png', at: '### Бросок двух D20', author: 'Алехандро Пачеко', caption: 'Если у вас Преимущество, используйте 18, а если Помеха — 3.'},
	{rule: 'social-interaction', file: '1/01-005.adventurers-bartering.png', at: 'top', author: 'Линда Литхен', caption: 'Персонажи накладывают чары на болотную каргу во время обмена магическими предметами.'},
	{rule: 'social-interaction', file: '1/01-006.social-interaction-example.png', at: '## Пример общения', author: 'Джон Грелло'},
	{rule: 'vision-and-light', file: '1/01-007.obscured-exploration.png', at: 'top', author: 'Давид Аструга'},
	{rule: 'exploration', file: '1/01-008.exploration-example.png', at: '## Пример исследования', author: 'Джон Грелло'},
	{rule: 'combat', file: '1/01-009.adventurers-in-combat.png', at: 'top', author: 'Крэйг Дж. Спиринг'},
	{rule: 'combat', file: '1/01-012.combat-example.png', at: '## Пример боя и нанесения урона', author: 'Джон Грелло'},
	{rule: 'size', file: '1/01-010.displacer-beast-combat.png', at: 'top', author: 'Игорь Гречаный', caption: 'Существа занимают пространство различных размеров. Ускользающий зверь занимает пространство размером 10 на 10 футов, а искатели приключений — 5 на 5 футов.'},
	{rule: 'mounted-combat', file: '1/01-011.giant-seahorse-mount.png', at: 'top', author: 'Gaboleps', caption: 'Паладин верхом на гигантском морском коньке спускается в подводное царство.'},
	{rule: 'character-creation', file: '2/02-001.world-traveling-explorers.png', at: 'top', author: 'Дмитрий Бурмак', caption: 'Путешествующие по мирам герои Хэнк, Бобби, Шейла, Диана и Престо стоят на пороге своего следующего приключения.'},
	{rule: 'character-creation', file: '2/02-002.character-choices.png', at: '### Выберите начальную экипировку', author: 'Крис Симен', caption: 'Подумайте о том, как ваш выбор направляет персонажа по дороге приключений.'},
	{rule: 'alignment', file: '2/02-009.alignments-ru.png', name: '02-009.alignments', at: '## Девять мировоззрений', author: 'Крис Симен', caption: 'Мировоззрения можно наглядно представить в виде специальной таблицы вместе с примерами существ, воплощающих их.'},
	{rule: 'tiers-of-play', file: '2/02-010.adventuring-equipment.png', at: 'top', author: 'Крис Симен', caption: 'Экипировка искателей приключений улучшается, когда они переходят на новые этапы игры.'},
	{rule: 'multiclassing', file: '2/02-011.paladin-warlock-multiclass.png', at: 'top', author: 'Крис Симен', caption: 'Персонаж с уровнями Паладина и Колдуна может черпать силы как в могущественной клятве, так и у потустороннего покровителя.'},
	{rule: 'vehicles', file: '6/07-001.inventor-vi.png', at: '## Крупный транспорт', author: 'Кайо Монтейра', caption: 'В небесах Эберрона изобретательница Вай и её Чинилы спасаются от Повелителя Клинков и падающего воздушного корабля, объятого зелёным пламенем!'},
	{rule: 'weapon', file: '6/07-058.simple-melee.png', at: 'end', author: 'Polar Engine, Джон Грелло, Майкл Бруссар', caption: 'Простое оружие ближнего боя'},
	{rule: 'weapon', file: '6/07-059.simple-range.png', at: 'end', author: 'Polar Engine, Джон Грелло, Майкл Бруссар', caption: 'Простое дистанционное оружие'},
	{rule: 'weapon', file: '6/07-061.martial-melee.png', at: 'end', author: 'Polar Engine, Джон Грелло, Майкл Бруссар', caption: 'Военное оружие ближнего боя'},
	{rule: 'weapon', file: '6/07-060.martial-range.png', at: 'end', author: 'Polar Engine, Джон Грелло, Майкл Бруссар', caption: 'Военное дистанционное оружие'},
	{rule: 'armor', file: '6/07-062.light-armor-and-shields.png', at: 'end', author: 'Polar Engine', caption: 'Лёгкая броня и щиты'},
	{rule: 'armor', file: '6/07-063.medium-armor.png', at: 'end', author: 'Polar Engine', caption: 'Средняя броня'},
	{rule: 'armor', file: '6/07-064.heavy-armor.png', at: 'end', author: 'Polar Engine', caption: 'Тяжёлая броня'},
	{rule: 'tools', file: '6/07-002.tools.png', at: 'top', author: 'Уэйн Ингленд'},
	{rule: 'spellcasting-focus', file: '6/07-003.arcane-focus.png', at: 'end', author: 'Игнатиус Буди', caption: 'Колдун направляет магию с помощью Мистического фокусирующего предмета.'},
	{rule: 'services', file: '6/07-006.wizard-familiar-shopping.png', at: 'top', author: 'Катерина Лэдон', caption: 'Волшебница и её фамильяр проводят день за покупками.'},
	{rule: 'spell', file: '7/08-001.jallarzi-mordenkainen-bigby.png', at: 'top', author: 'Кай Карпентер', caption: 'Архимаги Грейхока — Джалларзи, Морденкайнен и Бигби — подготавливают свои заклинания, открывая портал на другой план.'},
	{rule: 'spell-components', file: '7/08-002.aasimar-wizard.png', at: '### Материальные (М)', author: 'Мартина Фацкова', caption: 'С помощью кристалла аасимар-волшебник фокусирует магию Конуса холода.'},
	{rule: 'area-of-effect', file: '7/08-003.areas-of-effect-ru.png', name: '08-003.areas-of-effect', at: 'end', author: 'Ричард Виттерс'},
	// значки характеристик к таблицам эпитетов: вставляются вручную в ряды [flex], at: null — только файлы
	...['strength', 'dexterity', 'constitution', 'intelligence', 'wisdom', 'charisma'].map((ability, index) => ({
		rule: 'ability-scores-generation',
		file: `2/02-00${index + 3}.${ability}-icon.png`,
		at: null,
		author: 'Рэндал Маккей',
	})),
];

/** имя файла на сайте: phb2024-01-002-dice.webp */
const fileName = (image) => `phb2024-${(image.name || path.basename(image.file, path.extname(image.file))).replace(/\./g, '-')}.webp`;

async function convert(image) {
	const name = fileName(image);
	const target = path.join(TARGET, name);
	if (!fs.existsSync(target)) await sharp(path.join(SOURCE, image.file)).webp({lossless: true}).toFile(target);
	const {width, height} = await sharp(target).metadata();
	for (const size of SIZES) {
		const variant = path.join(TARGET, String(size), name);
		if (fs.existsSync(variant)) continue;
		fs.mkdirSync(path.dirname(variant), {recursive: true});
		await sharp(target).resize({width: Math.min(size, width)}).webp({quality: 90}).toFile(variant);
	}
	return {name, width, height};
}

const escape = (text) => String(text).replace(/"/g, '«').replace(/\]/g, ')');

function tag(image, file) {
	const attrs = [
		['id', path.basename(file.name, '.webp')],
		['src', `rules/${file.name}`],
		['width', file.width],
		['height', file.height],
		...(file.height > file.width ? [['side', 'right']] : []),
		...(image.caption ? [['caption', image.caption]] : []),
		['author', image.author],
	];
	return `[img ${attrs.map(([key, value]) => `${key}="${escape(value)}"`).join(' ')} /]`;
}

/** после первого абзаца, под заголовком или в конце; абзацем считается строка, не начинающаяся с разметки блока */
function insert(text, line, at) {
	const lines = text.split('\n');
	if (at === 'end') return [...lines, line].join('\n');
	if (at === 'top') {
		const index = lines.findIndex((item) => item.trim() && !/^(#|\[|\||\*\s)/.test(item));
		lines.splice(index + 1, 0, line);
		return lines.join('\n');
	}
	const index = lines.findIndex((item) => item.trim() === at);
	if (index < 0) throw new Error(`нет строки «${at}»`);
	lines.splice(index + 1, 0, line);
	return lines.join('\n');
}

async function main() {
	const apply = process.argv.includes('--apply');
	fs.mkdirSync(TARGET, {recursive: true});
	const db = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});
	const ids = [...new Set(IMAGES.map((image) => image.rule))];
	const [rows] = await db.query('SELECT id, description FROM rule WHERE id IN (?)', [ids]);
	const texts = new Map(rows.map((row) => [row.id, row.description]));
	const changed = new Set();
	const files = [];
	for (const image of IMAGES) {
		if (!texts.has(image.rule)) throw new Error(`нет статьи ${image.rule}`);
		const file = await convert(image);
		files.push(file.name);
		if (image.at === null) continue;
		const current = texts.get(image.rule);
		const existing = (current.match(/\[img [^\]]*\/\]/g) || []).find((item) => item.includes(`src="rules/${file.name}"`));
		if (existing) {
			if (file.height > file.width && !existing.includes(' side="')) {
				texts.set(image.rule, current.replace(existing, existing.replace(/ (caption|author)=/, ' side="right" $1=')));
				changed.add(image.rule);
			}
			continue;
		}
		texts.set(image.rule, insert(texts.get(image.rule), tag(image, file), image.at));
		changed.add(image.rule);
	}

	fs.writeFileSync(
		path.join(WORK, 'out', 'rules-images.txt'),
		files.flatMap((name) => [`rules/${name}`, ...SIZES.map((size) => `rules/${size}/${name}`)]).join('\n'),
	);
	console.log(`картинок ${files.length}, статей с новыми картинками ${changed.size}`);

	if (apply) {
		for (const id of changed) await db.query('UPDATE rule SET description = ? WHERE id = ?', [texts.get(id), id]);
		console.log('база разработки обновлена');
	}
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});

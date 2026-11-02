const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {render} = require('./entries');
const {loadDictionaries, makeClean} = require('./dmg-text');

/**
 * Из DMG 2024, как на 5e.tools: сверхъестественные дары (благословения и чары, в том числе чары помещений Оплота) —
 * таблица supernatural_gift и раздел «Сверхъестественные дары»; осадные орудия — предметы типа SE.
 * Текст — entities-ru.json (translate-book.js). Без --apply пишет out/gifts-siege.json; с --apply перезаписывает записи.
 * Статьи-дети правил с теми же id, которые прежде создавал build-dmg.js, удаляются.
 */
const WORK = 'D:/OneDrive/Папка 1 прогон/правила/dmg2024';
const OUT = path.join(WORK, 'out');
const BOOK = 'XDMG';
const apply = process.argv.includes('--apply');

const SIZES = {T: 'T', S: 'S', M: 'M', L: 'L', H: 'H', G: 'G'};

/** осадные орудия из других книг: «Тирания драконов», гл. 10, «Крыши башен» (зона 6Б) */
const EXTRA_SIEGE = [
	{
		id: 'large-ballista',
		title: 'Большая баллиста',
		originalTitle: 'Large Ballista',
		type: 'SE',
		rarity: 'N',
		vehAc: 10,
		vehHp: 50,
		vehSize: 'L',
		description: [
			'Большие баллисты стоят на крышах башен у главных ворот Замка в облаках. Из них стреляют пилумами огры.',
			'Чтобы зарядить баллисту и выстрелить из неё, требуется действие, и баллиста может выстрелить лишь раз в ход. Огр, стреляя пилумом из баллисты, совершает эту атаку вместо своей обычной атаки пилумом.',
			'У баллисты {@rule immunity, Невосприимчивость} к урону Ядом и Психическому урону.',
			'## Действия',
			'_*Пилум.*_ _Бросок дальнобойной атаки:_ +7, дистанция 120/480 футов, одна цель. _Попадание:_ 14 (3d8) Колющего урона.',
		].join('\n'),
		source: [{book: 'ToD', page: 93}],
	},
];

const slug = (en) =>
	String(en)
		.toLowerCase()
		.replace(/'/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

async function main() {
	const db = await mysql.createConnection({host: process.env.DB_HOST, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME});
	const [rules] = await db.query('SELECT id, title, alternativeTitles FROM rule');
	const [items] = await db.query('SELECT id FROM item');
	const [bastions] = await db.query('SELECT id, originalTitle FROM bastion');
	const itemIds = new Set(items.map((row) => row.id));
	const {dictionaries} = await loadDictionaries(rules);
	const clean = makeClean({dictionaries, ruleIds: new Set(rules.map((r) => r.id))});
	const entities = JSON.parse(fs.readFileSync(path.join(WORK, 'entities-ru.json'), 'utf8'));
	const group = (name) => entities.find((g) => g.en === name).entries;

	const gifts = group('reward').map((entity) => {
		const id = slug(entity.en);
		const bastion = entity.seeAlsoFacility && bastions.find((b) => slug(b.originalTitle) === slug(String(entity.seeAlsoFacility[0]).split('|')[0]));
		return {
			id,
			title: entity.name.trim(),
			originalTitle: entity.en,
			kind: /Blessing/.test(entity.en) ? 'blessing' : 'charm',
			bastionId: bastion?.id || null,
			description: clean(render(entity.entries, 1).join('\n'), id),
			source: [{book: BOOK, page: entity.page}],
		};
	});

	const siege = group('object').map((entity) => {
		const id = slug(entity.en);
		const actions = entity.actionEntries ? ['## Действия', ...render(entity.actionEntries, 3)] : [];
		return {
			id,
			title: entity.name.trim(),
			originalTitle: entity.en,
			type: 'SE',
			rarity: 'N',
			vehAc: entity.ac ?? null,
			vehHp: entity.hp ?? null,
			vehSize: SIZES[(entity.size || [])[0]] || null,
			description: clean([...render(entity.entries, 1), ...actions].join('\n'), id),
			source: [{book: BOOK, page: entity.page}],
		};
	});
	siege.push(...EXTRA_SIEGE);
	const clash = siege.filter((s) => itemIds.has(s.id));

	fs.mkdirSync(OUT, {recursive: true});
	fs.writeFileSync(path.join(OUT, 'gifts-siege.json'), JSON.stringify({gifts, siege}, null, '\t'));
	console.log(`даров: ${gifts.length} (чары Оплота: ${gifts.filter((g) => g.bastionId).length}); осадных орудий: ${siege.length}; уже есть в предметах: ${clash.map((s) => s.id).join(', ') || 'нет'}`);

	if (apply) {
		const ids = [...gifts, ...siege].map((r) => r.id);
		await db.query('DELETE FROM rule WHERE id IN (?) AND parentId IN (?)', [ids, ['supernatural-gifts', 'siege-equipment']]);
		for (const g of gifts) {
			await db.query('DELETE FROM supernatural_gift WHERE id = ?', [g.id]);
			await db.query('INSERT INTO supernatural_gift (id, title, originalTitle, alternativeTitles, kind, bastionId, description, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?)', [
				g.id, g.title, g.originalTitle, '', g.kind, g.bastionId, g.description, JSON.stringify(g.source),
			]);
		}
		for (const s of siege) {
			if (itemIds.has(s.id)) {
				const [[row]] = await db.query('SELECT type FROM item WHERE id = ?', [s.id]);
				if (row.type !== 'SE') throw new Error(`${s.id}: такой предмет уже есть, и это не осадное орудие`);
			}
			await db.query('DELETE FROM item WHERE id = ?', [s.id]);
			await db.query('INSERT INTO item (id, title, originalTitle, type, rarity, vehAc, vehHp, vehSize, description, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [
				s.id, s.title, s.originalTitle, s.type, s.rarity, s.vehAc, s.vehHp, s.vehSize, s.description, JSON.stringify(s.source),
			]);
		}
		console.log(`в базе: даров ${gifts.length}, осадных орудий ${siege.length}`);
	}
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

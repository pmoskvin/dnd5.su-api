const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');
const sharp = require(process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp');

const {render} = require('./entries');
const {loadDictionaries, makeClean} = require('./dmg-text');
const {artist} = require('./artists');

/**
 * Оплоты из главы 8 DMG 2024, как на 5e.tools: правила владения Оплотом — одна статья bastion раздела «Правила»,
 * помещения (basic, special) — таблица bastion и раздел «Оплоты».
 * Текст — book-ru.json и bastions-ru.json (translate-book.js), картинки — с зеркала 5etools в dnd2-images/bastions.
 * Без --apply пишет только out/bastions.json; с --apply перезаписывает статьи правил и помещения.
 */
const WORK = 'D:/OneDrive/Папка 1 прогон/правила/dmg2024';
const OUT = path.join(WORK, 'out');
const IMAGES = 'D:/IdeaProjects/dnd2-images/bastions';
const IMAGE_SOURCE = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/';
const SIZES = [200, 400, 900];
const BOOK = 'XDMG';
const apply = process.argv.includes('--apply');

const FACILITIES = ['Bedroom', 'Dining Room', 'Parlor', 'Courtyard', 'Kitchen', 'Storage'];

/** статьи правил об оплотах; parts — разделы главы 8 по английским названиям, intro — вступление главы */
const PAGES = [
	{id: 'bastion', title: 'Оплот', en: 'Bastion', alt: ['Бастион', 'Оплоты'], intro: true, parts: ['Gaining a Bastion'], image: 'book/XDMG/194-10-001.bastion-by-the-sea.webp'},
	{id: 'bastion-turns', title: 'Ходы Оплота', en: 'Bastion Turns', parts: ['Bastion Turns'], image: 'book/XDMG/195-10-002.rogue-bastion.webp'},
	{id: 'bastion-map', title: 'Карта Оплота', en: 'Bastion Map', parts: ['Bastion Map'], image: 'book/XDMG/197-10-003.key.webp'},
	{id: 'basic-facilities', title: 'Простые помещения', en: 'Basic Facilities', parts: ['Basic Facilities'], skip: FACILITIES},
	{
		id: 'special-facilities',
		title: 'Особые помещения',
		en: 'Special Facilities',
		alt: ['Приказы Оплота'],
		parts: ['Special Facilities', 'Special Facility Descriptions!'],
		image: 'book/XDMG/196-10-004.bastions-over-time.webp',
	},
	{id: 'bastion-events', title: 'События в Оплоте', en: 'Bastion Events', parts: ['Bastion Events'], image: 'book/XDMG/202-10-009.spring-festival.webp'},
	{id: 'bastion-fall', title: 'Падение Оплота', en: 'Fall of a Bastion', parts: ['Fall of a Bastion']},
];

const SPACE = {cramped: 'Тесное', roomy: 'Просторное', vast: 'Обширное'};
const ORDERS = ['craft', 'empower', 'harvest', 'maintain', 'recruit', 'research', 'trade'];

function prerequisite(list) {
	if (!list || !list.length) return null;
	return list
		.map((p) => {
			if (p.spellcastingFocus === true) return 'Умение использовать заклинательную фокусировку';
			if (Array.isArray(p.spellcastingFocus)) {
				const kinds = {arcane: 'магическую фокусировку', tool: 'инструменты', holy: 'священный символ', druid: 'друидическую фокусировку'};
				return `Умение использовать ${p.spellcastingFocus.map((k) => kinds[k] || k).join(' или ')} как заклинательную фокусировку`;
			}
			if (p.expertise) return 'Экспертность в навыке';
			if (p.otherSummary) return 'Особенность «Боевой стиль» или «Защита без доспехов»';
			throw new Error(`неизвестное требование ${JSON.stringify(p)}`);
		})
		.join('; ');
}

function hirelings(list) {
	if (!list || !list.length) return null;
	return list.map((h) => (h.exact != null ? String(h.exact) : `${h.min}+`) + (h.space ? ` (${SPACE[h.space].toLowerCase()})` : '')).join(', ');
}

/** страницы раздела и всех его подразделов */
function pagesOf(node, pages = []) {
	if (!node || typeof node !== 'object') return pages;
	if (node.page) pages.push(node.page);
	for (const entry of [].concat(node.entries || [])) pagesOf(entry, pages);
	return pages;
}

function find(entries, en) {
	for (const entry of [].concat(entries || [])) {
		if (!entry || typeof entry !== 'object') continue;
		if (entry.en === en) return entry;
		const inner = find(entry.entries, en);
		if (inner) return inner;
	}
	return null;
}

const without = (entries, skip) =>
	[].concat(entries || [])
		.filter((e) => !(e && typeof e === 'object' && skip.includes(e.en)))
		.map((e) => (e && typeof e === 'object' && e.entries ? {...e, entries: without(e.entries, skip)} : e));

async function image(file, title, credit) {
	const name = path.basename(file).replace(/^[\d-]+\./, '').replace(/[^a-z0-9.-]+/gi, '-').toLowerCase();
	const target = path.join(IMAGES, name);
	fs.mkdirSync(IMAGES, {recursive: true});
	if (!fs.existsSync(target)) {
		const response = await fetch(IMAGE_SOURCE + file.split('/').map(encodeURIComponent).join('/'));
		if (!response.ok) throw new Error(`${file}: ${response.status}`);
		await sharp(Buffer.from(await response.arrayBuffer())).webp({lossless: true}).toFile(target);
	}
	const {width, height} = await sharp(target).metadata();
	for (const size of SIZES) {
		const variant = path.join(IMAGES, String(size), name);
		if (fs.existsSync(variant)) continue;
		fs.mkdirSync(path.dirname(variant), {recursive: true});
		await sharp(target).resize({width: Math.min(size, width)}).webp({quality: 90}).toFile(variant);
	}
	const attrs = [
		['id', `bastion-${path.basename(name, '.webp')}`],
		['src', `bastions/${name}`],
		['width', width],
		['height', height],
		...(height > width ? [['side', 'right']] : []),
		...(title ? [['caption', title.replace(/\.$/, '').replace(/([Бб])астион(?!н)/g, (whole, letter) => (letter === 'Б' ? 'Оплот' : 'оплот'))]] : []),
		...(credit ? [['author', artist(credit)]] : []),
	];
	return `[img ${attrs.map(([key, value]) => `${key}="${String(value).replace(/"/g, '«').replace(/\]/g, ')')}"`).join(' ')} /]`;
}

/** картинка встаёт после первого абзаца */
function withImage(text, tag) {
	if (!tag) return text;
	const lines = text.split('\n');
	const index = lines.findIndex((line) => line.trim() && !/^(#|\[|\||\*\s)/.test(line));
	lines.splice(index + 1, 0, tag);
	return lines.join('\n');
}

function shiftHeadings(text) {
	let depth = 0;
	return text
		.split('\n')
		.map((line) => {
			if (/^\[(inset|read|quote)\b/.test(line)) depth++;
			if (/^\[\/(inset|read|quote)\]/.test(line)) depth--;
			return !depth && /^#{1,5} /.test(line) ? '#' + line : line;
		})
		.join('\n');
}

function mergePages([root, ...rest]) {
	const ids = [root.id, ...rest.map((page) => page.id)];
	const description = [root.description, ...rest.map((page) => `## ${page.title}\n${shiftHeadings(page.description)}`)]
		.join('\n')
		.replace(new RegExp(`\\{@rule (${ids.join('|')}), ([^{}]+?)\\}`, 'g'), '$2')
		.replace('\n### Простые помещения\n', '\n### Список простых помещений\n');
	const source = [...new Map([root, ...rest].flatMap((page) => page.source).map((s) => [s.page, s])).values()].sort((a, b) => a.page - b.page);
	return {
		...root,
		alternativeTitles: [...new Set([...root.alternativeTitles, ...rest.flatMap((page) => [page.title, ...page.alternativeTitles])])],
		description,
		source,
	};
}

async function main() {
	const db = await mysql.createConnection({host: process.env.DB_HOST, user: process.env.DB_USERNAME, password: process.env.DB_PASSWORD, database: process.env.DB_NAME});
	const [rules] = await db.query('SELECT id, title, alternativeTitles FROM rule');
	const {dictionaries} = await loadDictionaries(rules);
	const clean = makeClean({dictionaries, ruleIds: new Set(rules.map((r) => r.id))});

	const chapter = JSON.parse(fs.readFileSync(path.join(WORK, 'book-ru.json'), 'utf8'))[7];
	const facilities = JSON.parse(fs.readFileSync(path.join(WORK, 'bastions-ru.json'), 'utf8'))[0].entries;
	const fluff = JSON.parse(fs.readFileSync(path.join(WORK, '5etools/fluff-bastions.json'), 'utf8')).facilityFluff.filter((f) => f.source === BOOK);
	// подписи картинок главы — из переведённого дерева
	const captions = new Map();
	const walkImages = (entries) => {
		for (const entry of [].concat(entries || [])) {
			if (!entry || typeof entry !== 'object') continue;
			if (entry.type === 'image') captions.set(entry.href.path, {title: entry.title, credit: entry.credit});
			if (entry.entries) walkImages(entry.entries);
		}
	};
	walkImages(chapter.entries);

	const records = [];
	const rulePages = [];
	for (const page of PAGES) {
		const pieces = [];
		if (page.intro) pieces.push(render(chapter.entries.filter((e) => typeof e === 'string'), 1).join('\n'));
		page.parts.forEach((part, i) => {
			const shallow = part.endsWith('!');
			const node = find(chapter.entries, part.replace(/!$/, ''));
			if (!node) throw new Error(`нет раздела ${part}`);
			let entries = without(node.entries, page.skip || []);
			if (shallow) entries = entries.filter((e) => typeof e === 'string');
			const body = render(entries, i === 0 && !page.intro ? 1 : 2).join('\n');
			pieces.push(i === 0 && !page.intro ? body : `## ${node.name.replace(/^#+\s*/, '')}\n${body}`);
		});
		const caption = page.image && captions.get(page.image);
		const tag = page.image ? await image(page.image, caption?.title, caption?.credit) : null;
		const description = withImage(clean(pieces.filter(Boolean).join('\n'), page.id), tag);
		const pages = [...new Set(page.parts.flatMap((part) => pagesOf(find(chapter.entries, part.replace(/!$/, '')))))].sort((a, b) => a - b);
		rulePages.push({
			id: page.id,
			title: page.title,
			originalTitle: page.en,
			alternativeTitles: page.alt || [],
			tags: ['bastion'],
			summary: description.split('\n').find((line) => line.trim() && !/^(#|\[|\||\*\s)/.test(line)) || '',
			description,
			source: pages.map((p) => ({book: BOOK, page: p})),
		});
	}
	rulePages.splice(0, rulePages.length, mergePages(rulePages));

	for (const facility of facilities) {
		const id = facility.en.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
		const art = fluff.find((f) => f.name === facility.en)?.images?.[0];
		const tag = art ? await image(art.href.path, null, art.credit) : null;
		records.push({
			id,
			title: facility.name.trim(),
			originalTitle: facility.en,
			alternativeTitles: [],
			kind: facility.facilityType,
			level: facility.level || null,
			prerequisite: prerequisite(facility.prerequisite),
			space: (facility.space || []).map((s) => SPACE[s]).join(', ') || null,
			hirelings: hirelings(facility.hirelings),
			orders: (facility.orders || []).filter((o) => ORDERS.includes(o)),
			sortOrder: 100,
			description: withImage(clean(render(facility.entries, 1).join('\n'), id), tag),
			source: [{book: BOOK, page: facility.page}],
		});
	}

	fs.mkdirSync(OUT, {recursive: true});
	fs.writeFileSync(path.join(OUT, 'bastions.json'), JSON.stringify({rules: rulePages, facilities: records}, null, '\t'));
	const untranslated = records.filter((r) => /⟦/.test(r.description) || /⟦/.test(r.title));
	console.log(`записей: ${records.length}; с непереведённым: ${untranslated.map((r) => r.id).join(', ') || 'нет'}`);

	if (apply) {
		for (const r of rulePages) {
			await db.query(
				'INSERT INTO rule (id, title, originalTitle, alternativeTitles, parentId, tags, summary, description, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) ON DUPLICATE KEY UPDATE parentId = VALUES(parentId), title = VALUES(title), originalTitle = VALUES(originalTitle), alternativeTitles = VALUES(alternativeTitles), tags = VALUES(tags), summary = VALUES(summary), description = VALUES(description), source = VALUES(source)',
				[r.id, r.title, r.originalTitle, r.alternativeTitles.join(','), r.id === 'bastion' ? null : 'bastion', r.tags.join(','), r.summary, r.description, JSON.stringify(r.source)],
			);
		}
		// статьи правил раньше лежали в таблице bastion
		await db.query('DELETE FROM bastion WHERE id IN (?)', [rulePages.map((r) => r.id)]);
		let inserted = 0;
		for (const r of records) {
			await db.query('DELETE FROM bastion WHERE id = ?', [r.id]);
			await db.query(
				'INSERT INTO bastion (id, title, originalTitle, alternativeTitles, kind, level, prerequisite, space, hirelings, orders, sortOrder, description, source) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
				[r.id, r.title, r.originalTitle, r.alternativeTitles.join(','), r.kind, r.level ?? null, r.prerequisite ?? null, r.space ?? null, r.hirelings ?? null, (r.orders || []).join(','), r.sortOrder, r.description, JSON.stringify(r.source)],
			);
			inserted++;
		}
		console.log(`в базе: статей правил ${rulePages.length}, помещений ${inserted}`);
	}
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

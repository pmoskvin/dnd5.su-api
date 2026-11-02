const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

process.env.RULES_WORK = 'D:/OneDrive/Папка 1 прогон/правила/dmg2024';
const {readChapter} = require('./sections');
const {render} = require('./entries');
const {renderBlocks, dropChapterReferences, onePerTarget, firstParagraph} = require('./render-blocks');
const {BOOK, ARTICLES, ELSEWHERE, FIXES, FAMILIES} = require('./dmg2024');
const {loadDictionaries, makeClean, normTitle} = require('./dmg-text');
const {artist} = require('./artists');
const sharp = require(process.env.SHARP_PATH || 'D:/OneDrive/Папка 1 прогон/картинки/_work/node_modules/sharp');

/**
 * Статьи правил из DMG 2024 → out/dmg-rules.json и отчёт; с --apply — в базу разработки:
 * новые статьи вставляются, в существующие дописываются части DMG (повторно не дописываются: в source уже есть XDMG).
 * Дерево книги — book-ru.json (translate-book.js), глава 7 — вёрстка idml/DMG2024.
 */
const WORK = process.env.RULES_WORK;
const OUT = path.join(WORK, 'out');
const apply = process.argv.includes('--apply');
/** перезаписать уже вставленные статьи DMG; дописки строятся заново от копии базы до DMG */
const update = process.argv.includes('--update');
const BACKUP = 'rule-backup-before-dmg.json';




function treeIndex() {
	const chapters = JSON.parse(fs.readFileSync(path.join(WORK, 'book-ru.json'), 'utf8'));
	const byPath = new Map();
	const walk = (entries, prefix) => {
		for (const entry of [].concat(entries || [])) {
			if (!entry || typeof entry !== 'object' || !entry.en || !entry.entries) continue;
			const key = `${prefix}/${entry.en}`;
			if (!byPath.has(key)) byPath.set(key, entry);
			walk(entry.entries, key);
		}
	};
	chapters.slice(0, 10).forEach((chapter, index) => {
		byPath.set(String(index + 1), chapter);
		walk(chapter.entries, String(index + 1));
	});
	return byPath;
}

const IMAGES = 'D:/IdeaProjects/dnd2-images/rules';
const IMAGE_SOURCE = 'https://raw.githubusercontent.com/5etools-mirror-3/5etools-img/main/';

/** картинки разделов статей: файл с зеркала 5etools → dnd2-images/rules/dmg2024-*.webp (+200/400/900), тег — в entry.tag */
async function attachImages(tree) {
	const used = new Set(ARTICLES.flatMap((a) => a.parts.filter((p) => !p.startsWith('idml:')).map((p) => p.replace(/!$/, ''))));
	const images = [];
	const walk = (entries) => {
		for (const entry of [].concat(entries || [])) {
			if (!entry || typeof entry !== 'object') continue;
			if (entry.type === 'image' && entry.href?.path) images.push(entry);
			for (const key of ['entries', 'images']) if (entry[key]) walk(entry[key]);
		}
	};
	for (const key of used) walk(tree.get(key)?.entries);
	for (const entry of images) {
		const name = `dmg2024-${path.basename(entry.href.path).replace(/[^a-z0-9.-]+/gi, '-').toLowerCase()}`;
		const target = path.join(IMAGES, name);
		if (!fs.existsSync(target)) {
			const response = await fetch(IMAGE_SOURCE + entry.href.path.split('/').map(encodeURIComponent).join('/'));
			if (!response.ok) throw new Error(`${entry.href.path}: ${response.status}`);
			await sharp(Buffer.from(await response.arrayBuffer())).webp({lossless: true}).toFile(target);
		}
		const {width, height} = await sharp(target).metadata();
		for (const size of [200, 400, 900]) {
			const variant = path.join(IMAGES, String(size), name);
			if (fs.existsSync(variant)) continue;
			fs.mkdirSync(path.dirname(variant), {recursive: true});
			await sharp(target).resize({width: Math.min(size, width)}).webp({quality: 90}).toFile(variant);
		}
		// подпись с отсылкой к главе («совет в конце этой главы») на сайте не к месту
		const raw = String(entry.title || '').replace(/^\*+|\*+$/g, '').replace(/\.$/, '').trim();
		const caption = raw && !/[A-Za-z]{4}/.test(raw) && !/глав/i.test(raw) ? raw : '';
		const attrs = [
			['id', path.basename(name, '.webp').replace(/\./g, '-')],
			['src', `rules/${name}`],
			['width', width],
			['height', height],
			...(height > width * 1.2 ? [['side', 'right']] : []),
			...(caption ? [['caption', caption]] : []),
			...(entry.credit ? [['author', artist(entry.credit)]] : []),
		];
		entry.tag = `[img ${attrs.map(([k, v]) => `${k}="${String(v).replace(/"/g, '«').replace(/]/g, ')')}"`).join(' ')} /]`;
	}
	console.log(`картинок: ${images.length}`);
}

const slug = (en) =>
	String(en)
		.toLowerCase()
		.replace(/'/g, '')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

const LEVELS = {1: [1, 4], 2: [5, 10], 3: [11, 16], 4: [17, 20]};
const DURATION = {instant: 'мгновенная', permanent: 'пока не уничтожена или не рассеяна'};

/** статья-ребёнок из записи 5etools: срабатывание, длительность и т. п. — врезными заголовками перед текстом; тяжесть — в properties */
function entityMarkdown(group, entity) {
	const lines = [];
	if (entity.trigger) lines.push(`_*Срабатывание.*_ ${entity.trigger.join('; ')}`);
	if (entity.duration) lines.push(`_*Длительность.*_ ${entity.duration.map((d) => DURATION[d.type] || d.type).join('; ')}`);
	if (entity.ac != null || entity.hp != null) lines.push(`*Класс брони* ${entity.ac ?? '—'}; *Пункты здоровья* ${entity.hp ?? '—'}`);
	lines.push(...render(entity.entries, 1));
	if (entity.actionEntries) lines.push('## Действия', ...render(entity.actionEntries, 3));
	return lines.join('\n');
}

function pagesOf(node, pages = new Set()) {
	if (!node || typeof node !== 'object') return pages;
	if (Array.isArray(node)) {
		node.forEach((child) => pagesOf(child, pages));
		return pages;
	}
	if (node.page) pages.add(node.page);
	for (const key of ['entries', 'items']) if (node[key]) pagesOf(node[key], pages);
	return pages;
}

function idmlIndex() {
	const {sections, floating} = readChapter({file: 'DMG2024', chapter: '7', title: 'Сокровища', stories: ['uc7526']});
	const list = sections.filter((s) => !s.path.includes('Магические предметы от А до Я'));
	list.floating = floating;
	return list;
}

function renderIdml(sections, key, base = 1) {
	// врезка вёрстки: 'float:<история>' — целиком, со своим заголовком
	if (key.startsWith('float:')) {
		const item = sections.floating.find((f) => f.story === key.slice(6));
		if (!item) throw new Error(`нет врезки ${key}`);
		const inset = item.blocks.find((block) => block.type === 'inset');
		return {title: inset?.title || '', text: `[inset]\n# ${inset?.title}\n${renderBlocks(inset?.blocks || item.blocks)}\n[/inset]`, pages: item.page ? [item.page] : [], inset: true};
	}
	const shallow = key.endsWith('!');
	const target = key.replace(/!$/, '').split(' > ');
	const self = sections.find((s) => s.path.join(' > ') === target.join(' > ') || (target.length === 1 && s.title === target[0] && s.level <= 1));
	if (!self) throw new Error(`нет раздела вёрстки ${key}`);
	const prefix = self.path.join(' > ');
	const lines = [renderBlocks(self.blocks)];
	if (!shallow) {
		for (const section of sections) {
			const own = section.path.join(' > ');
			if (!own.startsWith(`${prefix} > `)) continue;
			const depth = section.path.length - self.path.length;
			const level = depth + base - 1;
			lines.push(level <= 2 ? `${'#'.repeat(level + 1)} ${section.title}` : `_*${section.title}.*_`);
			lines.push(renderBlocks(section.blocks));
		}
	}
	return {title: self.title, text: lines.filter(Boolean).join('\n'), pages: []};
}

/** вложенные записи с английским названием из skip выбрасываются: врезки о самой книге и т. п. */
function without(entries, skip) {
	if (!skip.length) return entries;
	return [].concat(entries || [])
		.filter((entry) => !(entry && typeof entry === 'object' && skip.includes(entry.en)))
		.map((entry) => (entry && typeof entry === 'object' && entry.entries ? {...entry, entries: without(entry.entries, skip)} : entry));
}

function renderTree(tree, key, skip = [], base = 1) {
	const shallow = key.endsWith('!');
	const node = tree.get(key.replace(/!$/, ''));
	if (!node) throw new Error(`нет раздела книги ${key}`);
	const own = without(node.entries, skip);
	const entries = shallow ? own.filter((e) => typeof e === 'string' || !e.name || !['section', 'entries'].includes(e.type)) : own;
	const pages = shallow ? (node.page ? [node.page] : []) : [...pagesOf(node)];
	return {title: node.name.replace(/^#+\s*/, '').trim(), text: render(entries, base).join('\n'), pages, node};
}

async function main() {
	const db = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});
	const [rows] = await db.query('SELECT id, title, alternativeTitles, parentId, source, description FROM rule');
	const existing = new Map(rows.map((row) => [row.id, row]));

	const tree = treeIndex();
	if (process.argv.includes('--images')) await attachImages(tree);
	const idml = idmlIndex();


	const entities = JSON.parse(fs.readFileSync(path.join(WORK, 'entities-ru.json'), 'utf8'));
	const familyTitles = FAMILIES.filter((family) => !family.as).flatMap((family) =>
		(entities.find((g) => g.en === family.group)?.entries || []).map((entity) => ({id: slug(entity.en), titles: [entity.name.trim()]})),
	);
	const {dictionaries} = await loadDictionaries(rows, [...ARTICLES.filter((a) => !a.into).map((a) => ({id: a.id, titles: [a.title, ...(a.alt || [])]})), ...familyTitles]);
	const ruleIds = new Set([...existing.keys(), ...ARTICLES.map((a) => a.id), ...familyTitles.map((f) => f.id)]);

	// «раздел «Повествование» главы 2» → ссылка на статью, куда этот раздел попал
	const sectionTitles = new Map();
	const addTitle = (title, id) => {
		const key = normTitle(String(title).replace(/^#+\s*/, ''));
		if (key && !sectionTitles.has(key)) sectionTitles.set(key, id);
	};
	for (const article of ARTICLES) {
		if (!article.into) addTitle(article.title, article.id);
		for (const part of article.parts) {
			if (part.startsWith('idml:')) {
				const prefix = part.slice(5).replace(/!$/, '');
				for (const section of idml) if (section.path.join(' > ').startsWith(prefix) || section.title === prefix) addTitle(section.title, article.id);
				continue;
			}
			const walk = (node) => {
				if (!node || typeof node !== 'object') return;
				if (Array.isArray(node)) return node.forEach(walk);
				if (node.name && node.en) addTitle(node.name, article.id);
				if (node.entries) walk(node.entries);
			};
			walk(tree.get(part.replace(/!$/, '')));
		}
	}
	for (const row of rows) addTitle(row.title, row.id);
	const linkSection = (title, selfId) => {
		const id = sectionTitles.get(normTitle(title));
		return id && id !== selfId ? `«{@rule ${id}, ${title}}»` : `«${title}»`;
	};
	const clean = makeClean({dictionaries, ruleIds, linkSection});


	const claimed = new Set();
	const report = [];
	const result = [];
	for (const article of ARTICLES) {
		const pieces = [];
		const pages = new Set();
		article.parts.forEach((part, index) => {
			const base = index === 0 && !article.into ? 1 : 2;
			const rendered = part.startsWith('idml:') ? renderIdml(idml, part.slice(5), base) : renderTree(tree, part, article.skip || [], base);
			if (part.startsWith('idml:')) for (const page of (article.pages || {})[part] || []) pages.add(page);
			if (!part.startsWith('idml:')) claimed.add(part.replace(/!$/, ''));
			rendered.pages.forEach((page) => pages.add(page));
			const first = index === 0 && !article.into;
			pieces.push(first || rendered.inset ? rendered.text : `## ${rendered.title}\n${rendered.text}`);
		});
		let joined = pieces.filter(Boolean).join('\n');
		for (const [id, from, to] of FIXES) {
			if (id !== article.id) continue;
			if (!joined.includes(from)) report.push(`${id}: правка не нашла «${from.slice(0, 60)}»`);
			joined = joined.split(from).join(to);
		}
		// перечень членов семейства («* Глубокая вода») — ссылки в каждой строке, даже если понятие уже связано в тексте
		const text = clean(joined, article.id).replace(/^\* ([^{}\n]+)$/gm, (line, title) => {
			const found = familyTitles.find((f) => normTitle(f.titles[0]) === normTitle(title));
			return found ? `* {@rule ${found.id}, ${title}}` : line;
		});
		const leftovers = text.match(/[^.\n]*(?:глав[аеуы]? \d|в главе|приложени[еи] [А-Г]|⟦)[^.\n]*/gi);
		if (leftovers) report.push(`${article.id}: ${leftovers.map((line) => line.trim().slice(0, 160)).join(' | ')}`);
		const source = [...pages].sort((a, b) => a - b).map((page) => ({book: BOOK, page}));
		if (article.into) {
			const row = existing.get(article.id);
			if (!row) throw new Error(`${article.id}: такой статьи нет`);
			// дописка уже в статье, если в ней есть первый заголовок дописки (XDMG в источниках бывает и раньше: огнестрел, яды)
			const done = row.description.includes(text.split('\n')[0]);
			const pagesBefore = (row.source || []).filter((s) => !(s.book === BOOK && source.some((p) => p.page === s.page)));
			result.push({id: article.id, into: true, done, append: text, source: [...pagesBefore, ...source]});
		} else {
			result.push({
				id: article.id,
				title: article.title,
				originalTitle: article.en,
				alternativeTitles: article.alt || [],
				parentId: article.parent || null,
				tags: article.tags,
				summary: firstParagraph(text),
				description: text,
				source,
				exists: existing.has(article.id),
			});
		}
	}

	for (const family of FAMILIES) {
		const group = entities.find((g) => g.en === family.group);
		if (!group) throw new Error(`нет группы ${family.group}`);
		// записи живут в другом разделе сайта (предметы, дары): в статье-родителе — список ссылок на них
		if (family.as) {
			const parent = result.find((r) => r.id === family.parent);
			const entries = [...group.entries.map((entity) => ({id: slug(entity.en), title: entity.name.trim()})), ...(family.extra || [])];
			const link = ({id, title}) => (family.as === 'item' ? `* {@item ${id}, ${title}}` : `* [${title}](/supernatural-gifts/${id})`);
			// перечень в тексте книги («* Баллиста») становится ссылками, недостающие записи встают в его конец
			const listed = new Set();
			const lines = parent.description.split('\n').map((line) => {
				const found = entries.find((e) => line.trim() === `* ${e.title}`);
				if (!found) return line;
				listed.add(found.id);
				return link(found);
			});
			const missing = entries.filter((e) => !listed.has(e.id)).map(link);
			if (listed.size) {
				const last = lines.map((line, i) => (/^\* \{@item |^\* \[/.test(line) ? i : -1)).filter((i) => i >= 0).pop();
				lines.splice(last + 1, 0, ...missing);
				parent.description = lines.join('\n');
			} else parent.description = `${parent.description}\n## ${family.listTitle}\n${missing.join('\n')}`;
			continue;
		}
		for (const entity of group.entries) {
			if (family.bastion === false && entity.seeAlsoFacility) continue;
			const id = slug(entity.en);
			const {parent = family.parent, tags = family.tags, hazardKind} = family.byName?.[entity.en] || {};
			const text = clean(entityMarkdown(family.group, entity), id);
			if (/⟦/.test(text)) report.push(`${id}: не переведено ${text.match(/⟦[^⟧]*⟧/g).slice(0, 2).join(' | ').slice(0, 160)}`);
			result.push({
				id,
				title: entity.name.trim(),
				originalTitle: entity.en,
				alternativeTitles: [],
				parentId: parent,
				tags,
				summary: firstParagraph(text),
				description: text,
				source: entity.page ? [{book: BOOK, page: entity.page}] : [],
				properties:
					entity.rating || hazardKind
						? {threat: entity.rating?.map((r) => ({severity: r.threat, levels: LEVELS[r.tier]})), hazardKind}
						: null,
				exists: existing.has(id) && existing.get(id).parentId !== parent ? 'conflict' : existing.has(id),
			});
		}
	}

	for (const key of tree.keys()) {
		const depth = key.split('/').length;
		if (depth !== 2 || claimed.has(key) || ELSEWHERE.some((prefix) => key.startsWith(prefix))) continue;
		const partly = [...claimed].some((c) => c.startsWith(`${key}/`));
		report.push(`${partly ? 'частично' : 'не взят'}: ${key}`);
	}
	for (const key of tree.keys()) {
		if (key.split('/').length !== 3) continue;
		const parent = key.slice(0, key.lastIndexOf('/'));
		if (claimed.has(key) || claimed.has(parent) || !(['частично'].some(() => [...claimed].some((c) => c.startsWith(`${parent}/`))))) continue;
		report.push(`  не взят подраздел: ${key}`);
	}

	fs.mkdirSync(OUT, {recursive: true});
	fs.writeFileSync(path.join(OUT, 'dmg-rules.json'), JSON.stringify(result, null, '\t'));
	fs.writeFileSync(
		path.join(OUT, 'dmg-preview.md'),
		result.map((r) => `\n\n======== ${r.id}${r.into ? ' (дописка)' : ` — ${r.title}`}\n${r.into ? r.append : r.description}`).join(''),
	);
	fs.writeFileSync(path.join(OUT, 'dmg-report.txt'), report.join('\n'));
	console.log(`статей: ${result.filter((r) => !r.into).length} новых, ${result.filter((r) => r.into).length} дописок; замечаний ${report.length}`);

	if (apply && update) {
		const backup = new Map(JSON.parse(fs.readFileSync(path.join(WORK, BACKUP), 'utf8')).map((row) => [row.id, row]));
		let updated = 0;
		for (const r of result) {
			if (r.into) {
				const before = backup.get(r.id);
				if (!before) throw new Error(`${r.id}: нет в копии базы`);
				const sourceBefore = (typeof before.source === 'string' ? JSON.parse(before.source) : before.source) || [];
				const pagesBefore = sourceBefore.filter((s) => !(s.book === BOOK && r.source.some((p) => p.page === s.page)));
				await db.query('UPDATE rule SET description = ?, source = ? WHERE id = ?', [`${before.description.trim()}\n${r.append}`, JSON.stringify([...pagesBefore, ...r.source.filter((s) => s.book === BOOK)]), r.id]);
			} else if (r.exists && r.exists !== 'conflict') {
				await db.query('UPDATE rule SET title = ?, originalTitle = ?, alternativeTitles = ?, parentId = ?, tags = ?, summary = ?, description = ?, source = ?, properties = ? WHERE id = ?', [r.title, r.originalTitle, r.alternativeTitles.join(','), r.parentId, r.tags.join(','), r.summary, r.description, JSON.stringify(r.source), r.properties ? JSON.stringify(r.properties) : null, r.id]);
			} else continue;
			updated++;
		}
		console.log(`в базе перезаписано: ${updated}`);
	}
	if (apply) {
		let inserted = 0;
		let appended = 0;
		for (const r of result) {
			if (r.into) {
				if (r.done) continue;
				const row = existing.get(r.id);
				await db.query('UPDATE rule SET description = ?, source = ? WHERE id = ?', [`${row.description.trim()}\n${r.append}`, JSON.stringify(r.source), r.id]);
				appended++;
			} else {
				if (r.exists) {
					if (r.exists === 'conflict') console.warn(`${r.id}: такой id уже занят другой статьёй`);
					continue;
				}
				await db.query(
					'INSERT INTO rule (id, title, originalTitle, alternativeTitles, parentId, tags, summary, description, source, properties) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
					[r.id, r.title, r.originalTitle, r.alternativeTitles.join(','), r.parentId, r.tags.join(','), r.summary, r.description, JSON.stringify(r.source), r.properties ? JSON.stringify(r.properties) : null],
				);
				inserted++;
			}
		}
		console.log(`в базе: новых ${inserted}, дописано ${appended}`);
	}
	await db.end();
}

main().catch((error) => {
	console.error(error);
	process.exit(1);
});

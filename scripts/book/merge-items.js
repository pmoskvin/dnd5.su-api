const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {RU_RARITY, RU_TYPE} = require('./items');
const {englishVariantName} = require('./terms');

const NUMBERS = new RegExp('[0-9]+(?:d[0-9]+)?', 'g');
const ATTUNE = new RegExp('требует настроенности', 'i');
const BRACKETS = new RegExp('[(][^)]*[)]', 'g');
const VARIANT = new RegExp('[(]([^)]+)[)] *' + String.fromCharCode(36));

const titles = new Map();

function isItem(node) {
	return Boolean(node) && Array.isArray(node.entries) && node.entries.some((e) => e && e.type === 'properties');
}

function collectItems(chapters, book) {
	// статьями предметов считаются только разделы приложения: в главах так же набраны ПМ и события
	const only = book && book.itemsChapter;
	const source = only ? chapters.filter((chapter) => chapter.order === only) : chapters;
	const found = [];
	(function walk(node, parent) {
		if (Array.isArray(node)) return node.forEach((n) => walk(n, parent));
		if (!node || typeof node !== 'object') return;
		if (isItem(node)) {
			found.push(node);
		} else if (node.name && VARIANT.test(node.name) && parent && parent.name && Array.isArray(node.entries)) {
			found.push(node);
			titles.set(node, parent.name);
		}
		for (const key of Object.keys(node)) walk(node[key], node);
	})(source.map((c) => c.content), null);
	return found;
}

/**
 * Раздел с общей частью: «Драконьи маски» — это не предмет, а вступление и общие особенности
 * пяти масок. Отдельной записью такой раздел не заводится, его текст приписывается каждой маске.
 */
function sharedIntros(chapters, book) {
	const intros = new Map();
	const skipped = new Set();
	const source = book.itemsChapter ? chapters.filter((chapter) => chapter.order === book.itemsChapter) : chapters;
	for (const config of book.sharedItems || []) {
		const section = findSection(source, config.section);
		if (!section) {
			console.log(`нет раздела «${config.section}» с общей частью`);
			continue;
		}
		skipped.add(section);
		const skip = new Set(config.skip || []);
		const shared = [];
		const targets = [];
		for (const entry of section.entries) {
			if (isItem(entry)) {
				if (!skip.has(entry.name)) targets.push(entry);
			} else {
				shared.push(entry);
				if (entry && typeof entry === 'object') skipped.add(entry);
			}
		}
		const text = entriesText({entries: shared});
		for (const node of targets) intros.set(node, text);
	}
	return {intros, skipped};
}

function findSection(chapters, name) {
	let found = null;
	(function walk(node) {
		if (found || !node) return;
		if (Array.isArray(node)) return node.forEach(walk);
		if (typeof node !== 'object') return;
		if (node.name === name) {
			found = node;
			return;
		}
		for (const key of Object.keys(node)) walk(node[key]);
	})(chapters.map((c) => c.content));
	return found;
}

function rarityOf(node) {
	const properties = node.entries.find((e) => e && e.type === 'properties');
	const variant = !properties && node.name ? node.name.match(VARIANT) : null;
	const text = properties ? properties.entry.toLowerCase() : variant ? variant[1].toLowerCase() : '';
	const attune = ATTUNE.test(text);
	const clean = text.replace(BRACKETS, ' ');
	const found = RU_RARITY.find((r) => clean.includes(r.stem));
	const type = RU_TYPE.find((t) => clean.includes(t.stem));
	return {rarity: found ? found.code : null, type: type || null, attune, text};
}

function hasVariants(node) {
	return Array.isArray(node.entries) && node.entries.some((e) => e && e.name && VARIANT.test(e.name));
}

function appendix(node) {
	return (node.page || 0) >= 200;
}

function tokens(text) {
	return new Set(String(text || '').match(NUMBERS) || []);
}

function similarity(a, b) {
	const left = tokens(a);
	const right = tokens(b);
	if (!left.size || !right.size) return 0;
	let common = 0;
	for (const token of left) if (right.has(token)) common += 1;
	return common / Math.max(left.size, right.size);
}

function nodeText(node) {
	return node.entries
		.filter((e) => typeof e === 'string')
		.concat(
			node.entries
				.filter((e) => e && e.entries)
				.flatMap((e) => e.entries.filter((x) => typeof x === 'string')),
		)
		.join(' ');
}

function match(nodes, items) {
	const pairs = [];
	const used = new Set();
	const scored = [];
	for (const node of nodes) {
		if (hasVariants(node)) continue;
		const {rarity, type, attune} = rarityOf(node);
		const variant = englishVariantName(node.name);
		for (const item of items) {
			const variantMatch = variant ? item.originalTitle.includes(variant) : false;
			if (variant && !variantMatch) continue;
			if (!variantMatch && rarity && item.rarity && rarity !== item.rarity) continue;
			if (!variantMatch && attune !== Boolean(item.reqAttune)) continue;
			if (appendix(node) !== appendix(item)) continue;
			const typeMatch = type ? (type.code === 'wondrous' ? Boolean(item.wondrous) : type.code === item.type) : false;
			const score = similarity(nodeText(node), item.originalDescription) + (typeMatch ? 0.5 : 0) + (variantMatch ? 2 : 0) + 0.01;
			scored.push({node, item, score});
		}
	}
	scored.sort((a, b) => b.score - a.score);
	const taken = new Map();
	for (const pair of scored) {
		if (pair.score <= 0 || taken.has(pair.node) || used.has(pair.item.id)) continue;
		taken.set(pair.node, pair.item);
		used.add(pair.item.id);
	}
	for (const node of nodes) pairs.push({node, item: taken.get(node) || null});
	return pairs;
}

function replaceItems(chapters, links) {
	const walk = (node) => {
		if (Array.isArray(node)) return node.map(walk);
		if (!node || typeof node !== 'object') return node;
		const id = links.get(node);
		if (id) return `{@item-block ${id}}`;
		const copy = {};
		for (const key of Object.keys(node)) copy[key] = walk(node[key]);
		return copy;
	};
	return walk(chapters);
}

function applyStatblockLinks(book, chapters) {
	const file = path.join(book.out, 'statblock-links.json');
	if (!fs.existsSync(file)) return chapters;
	const links = JSON.parse(fs.readFileSync(file, 'utf8'));
	const byKey = new Map(links.map((l) => [`${l.page}|${l.name}`, l.id]));
	const walk = (node) => {
		if (Array.isArray(node)) return node.map(walk);
		if (!node || typeof node !== 'object') return node;
		if (node.type === 'statblock') {
			const id = byKey.get(`${node.page}|${node.name}`);
			if (id) return `{@statblock ${id}}`;
			if (!node.name) {
				const entries = node.sections
					.flatMap((section) => section.entries)
					.map((entry) => (typeof entry === 'string' ? entry : {type: 'entries', name: entry.name, entries: [entry.entry]}));
				return {type: 'entries', page: node.page, entries};
			}
			return node;
		}
		const copy = {};
		for (const key of Object.keys(node)) copy[key] = walk(node[key]);
		return copy;
	};
	return walk(chapters);
}

function paragraphsOn(chapters, page, match) {
	const found = [];
	(function walk(node, current) {
		if (Array.isArray(node)) return node.forEach((n) => walk(n, current));
		if (typeof node === 'string') {
			if (current === page && node.includes(match)) found.push(node);
			return;
		}
		if (!node || typeof node !== 'object') return;
		const next = node.page || current;
		for (const key of Object.keys(node)) walk(node[key], next);
	})(chapters.map((c) => c.content), null);
	return found.join(' ');
}

/**
 * Текст статьи предмета: абзацы, а особенности — врезными заголовками, как в книге.
 * Так же собирается общий предмет: его разновидности отдельными записями не заводятся.
 */
function entriesText(node) {
	const parts = [];
	for (const entry of node.entries) {
		if (typeof entry === 'string') parts.push(entry);
		else if (entry && entry.type === 'list' && Array.isArray(entry.items)) {
			// список на сайте размечается звёздочкой в начале строки
			parts.push(entry.items.map((item) => `* ${typeof item === 'string' ? item : item.entry || ''}`).join('\n'));
		} else if (entry && entry.name && Array.isArray(entry.entries)) {
			const text = entry.entries.filter((item) => typeof item === 'string').join(' ');
			parts.push(`*_${entry.name}._* ${text}`.trim());
		}
	}
	// на сайте абзацы разделяются одним переводом строки: с двумя получается пустой абзац
	return parts.join('\n');
}

/**
 * Строка свойств книги («Чудесный предмет, обычный») против записи 5e.tools: редкость, тип
 * и настроенность должны совпадать. Расхождение — либо ошибка сопоставления, либо правка перевода.
 */
function checkProperties(merged) {
	const problems = [];
	for (const item of merged) {
		if (!item.properties) continue;
		const clean = item.properties.replace(BRACKETS, ' ');
		const rarity = RU_RARITY.find((r) => clean.includes(r.stem));
		const type = RU_TYPE.find((t) => clean.includes(t.stem));
		const attune = ATTUNE.test(item.properties);
		const notes = [];
		if (rarity && item.rarity && rarity.code !== item.rarity) notes.push(`редкость ${item.rarity} против «${rarity.stem}…»`);
		if (attune !== Boolean(item.reqAttune)) notes.push(attune ? 'в книге требует настроенности' : 'в книге настроенность не нужна');
		if (type && type.code === 'wondrous' && !item.wondrous) notes.push('в книге чудесный предмет');
		if (type && type.code !== 'wondrous' && item.wondrous) notes.push(`в книге не чудесный предмет, а «${type.stem}»`);
		if (notes.length) problems.push(`${item.title}: ${notes.join('; ')}`);
	}
	if (problems.length) console.log(`свойства книги расходятся с 5e.tools:\n  ${problems.join('\n  ')}`);
}

function itemTitle(node) {
	const parent = titles.get(node);
	if (!parent) return node.name;
	const variant = node.name.replace(VARIANT, '').trim();
	return `${parent} (${variant.toLowerCase()})`;
}

function main() {
	const book = ensureDirs(loadBook());
	const chapters = applyStatblockLinks(book, JSON.parse(fs.readFileSync(book.ruFile, 'utf8')));
	const items = JSON.parse(fs.readFileSync(path.join(book.out, 'items-en.json'), 'utf8'));
	const {intros, skipped} = sharedIntros(chapters, book);
	const nodes = collectItems(chapters, book).filter((node) => !skipped.has(node));
	const keep = new Set(book.keepItems || []);

	// одна статья на все разновидности: отдельные записи вариантов не заводим
	const generic = [];
	for (const config of book.genericItems || []) {
		const node = nodes.find((item) => item.name === config.section);
		if (!node) console.log(`нет раздела «${config.section}» для общего предмета ${config.id}`);
		else generic.push({config, node});
	}
	const genericNames = new Set(generic.map((item) => item.config.section));
	const variantNodes = nodes.filter((node) => genericNames.has(titles.get(node)) || genericNames.has(node.name));
	const variantItems = items.filter((item) => generic.some(({config}) => item.id.startsWith(config.id + '-')));

	// ручное сопоставление: пять драконьих масок различаются только цветом, автоматика их путает
	const byName = new Map(Object.entries(book.itemIds || {}));
	const manual = nodes.filter((node) => byName.has(node.name));
	const manualItems = new Set([...byName.values()]);

	const pairs = match(
		nodes.filter((node) => !variantNodes.includes(node) && !manual.includes(node)),
		items.filter((item) => !variantItems.includes(item) && !manualItems.has(item.id)),
	).concat(manual.map((node) => ({node, item: items.find((item) => item.id === byName.get(node.name)) || null})));

	const merged = [];
	const links = new Map();
	for (const {node, item} of pairs) {
		if (!item) {
			console.log(`нет пары в items: ${node.name} (стр. ${node.page})`);
			continue;
		}
		const {text} = rarityOf(node);
		const intro = intros.get(node);
		merged.push({
			...item,
			title: itemTitle(node),
			properties: text,
			description: [intro, entriesText(node)].filter(Boolean).join('\n'),
			page: node.page,
			source: [{book: book.id, page: node.page}],
			// предмет уже заведён на сайте: в книге на него ссылаемся, а запись не трогаем
			...(keep.has(item.id) ? {keep: true} : {}),
		});
		links.set(node, item.id);
	}

	for (const {config, node} of generic) {
		const base = variantItems.find((item) => item.id.startsWith(config.id + '-'));
		if (!base) {
			console.log(`нет записей 5e.tools для общего предмета ${config.id}`);
			continue;
		}
		const {text, rarity} = rarityOf(node);
		merged.push({
			...base,
			id: config.id,
			title: node.name,
			originalTitle: config.originalTitle || base.originalTitle.replace(BRACKETS, '').trim(),
			// «различной редкости»: у разновидностей она разная
			rarity: rarity || 'V',
			properties: text,
			description: entriesText(node),
			page: node.page,
			source: [{book: book.id, page: node.page}],
		});
	}

	for (const extra of book.extraItems || []) {
		const item = items.find((i) => i.id === extra.id);
		if (!item) {
			console.log(`нет записи 5e.tools: ${extra.id}`);
			continue;
		}
		// описание либо по абзацу главы, либо написанное руками: отдельной статьи у предмета нет
		const manual = (book.descriptions && book.descriptions.items) || {};
		const description = extra.match ? paragraphsOn(chapters, extra.page, extra.match) : manual[extra.id];
		if (!description) console.log(`не нашёлся текст предмета ${extra.title} на стр. ${extra.page}`);
		merged.push({
			...item,
			title: extra.title,
			description,
			page: extra.page,
			source: [{book: book.id, page: extra.page}],
			...(keep.has(item.id) ? {keep: true} : {}),
		});
	}

	checkProperties(merged);
	fs.writeFileSync(path.join(book.out, 'items.json'), JSON.stringify(merged, null, '\t'), 'utf8');
	fs.writeFileSync(book.ruLinkedFile, JSON.stringify(replaceItems(chapters, links), null, '\t'), 'utf8');
	// разновидности общего предмета ушли в его описание — это не пропажа
	const missing = items.filter((i) => !merged.some((m) => m.id === i.id) && !variantItems.includes(i));
	console.log(`сопоставлено предметов: ${merged.length} из ${nodes.length} блоков вёрстки и ${items.length} записей`);
	const lost = missing.filter((i) => !keep.has(i.id));
	const known = missing.filter((i) => keep.has(i.id));
	if (lost.length) console.log(`нет блока в вёрстке: ${lost.map((i) => i.originalTitle).join(', ')}`);
	if (known.length) console.log(`нет блока в вёрстке, но запись уже есть: ${known.map((i) => i.originalTitle).join(', ')}`);
	const kept = merged.filter((item) => item.keep);
	if (kept.length) console.log(`уже заведены, запись не трогаем: ${kept.map((i) => i.title).join(', ')}`);
}

if (require.main === module) main();

module.exports = {collectItems, match};

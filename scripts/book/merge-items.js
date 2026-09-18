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

function collectItems(chapters) {
	const found = [];
	(function walk(node, parent) {
		if (Array.isArray(node)) return node.forEach((n) => walk(n, parent));
		if (!node || typeof node !== 'object') return;
		if (Array.isArray(node.entries) && node.entries.some((e) => e && e.type === 'properties')) {
			found.push(node);
		} else if (node.name && VARIANT.test(node.name) && parent && parent.name && Array.isArray(node.entries)) {
			found.push(node);
			titles.set(node, parent.name);
		}
		for (const key of Object.keys(node)) walk(node[key], node);
	})(chapters.map((c) => c.content), null);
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
		if (id) {
			const copy = {...node, entries: [`{@itemParams ${id}}`]};
			return copy;
		}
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
 * Текст общего предмета: вступление статьи, а за ним разновидности врезными заголовками —
 * в книге они набраны так же, отдельными записями в базе им делать нечего.
 */
function genericText(node) {
	const parts = [];
	for (const entry of node.entries) {
		if (typeof entry === 'string') parts.push(entry);
		else if (entry && entry.name && Array.isArray(entry.entries)) {
			const text = entry.entries.filter((item) => typeof item === 'string').join(' ');
			parts.push(`*${entry.name}.* ${text}`.trim());
		}
	}
	return parts.join('\n\n');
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
	const nodes = collectItems(chapters);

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

	const pairs = match(
		nodes.filter((node) => !variantNodes.includes(node)),
		items.filter((item) => !variantItems.includes(item)),
	);

	const merged = [];
	const links = new Map();
	for (const {node, item} of pairs) {
		if (!item) {
			console.log(`нет пары в items: ${node.name} (стр. ${node.page})`);
			continue;
		}
		const {text} = rarityOf(node);
		merged.push({
			...item,
			title: itemTitle(node),
			properties: text,
			description: nodeText(node),
			page: node.page,
			source: [{book: book.id, page: node.page}],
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
			description: genericText(node),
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
		const description = paragraphsOn(chapters, extra.page, extra.match);
		if (!description) console.log(`не нашёлся текст предмета ${extra.title} на стр. ${extra.page}`);
		merged.push({
			...item,
			title: extra.title,
			description,
			page: extra.page,
			source: [{book: book.id, page: extra.page}],
		});
	}

	fs.writeFileSync(path.join(book.out, 'items.json'), JSON.stringify(merged, null, '\t'), 'utf8');
	fs.writeFileSync(book.ruLinkedFile, JSON.stringify(replaceItems(chapters, links), null, '\t'), 'utf8');
	// разновидности общего предмета ушли в его описание — это не пропажа
	const missing = items.filter((i) => !merged.some((m) => m.id === i.id) && !variantItems.includes(i));
	console.log(`сопоставлено предметов: ${merged.length} из ${nodes.length} блоков вёрстки и ${items.length} записей`);
	if (missing.length) console.log(`нет блока в вёрстке: ${missing.map((i) => i.originalTitle).join(', ')}`);
}

if (require.main === module) main();

module.exports = {collectItems, match};

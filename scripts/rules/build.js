const fs = require('fs');
const path = require('path');
require('dotenv').config({path: path.resolve(__dirname, '../../.env'), quiet: true});
const mysql = require('mysql2/promise');

const {readAll, WORK} = require('./sections');
const {BOOK, ARTICLES, GLOSSARY_FAMILIES, FAMILY_TAGS, DEFAULT_TAGS, FIXES, ADDITIONS} = require('./phb2024');
const {markupText, buildIndex} = require('../book/markup');
const {renderBlocks, dropChapterReferences, onePerTarget, firstParagraph} = require('./render-blocks');
const {loadDictionary} = require('../book/markup-dictionary');

const OUT = path.join(WORK, 'out');
const CHAPTER_BOOK_INDEX = {1: 1, 2: 2, 3: 3, 4: 4, 5: 5, 6: 6, 7: 7};
const TERM_ALIASES = {'total-cover': 'cover'};

const keyOf = (section) => `${section.chapter}:${section.path.join(' > ')}`;
const normTitle = (text) =>
	String(text || '')
		.toLowerCase()
		.replace(/ё/g, 'е')
		.replace(/\s*\[[^\]]*\]\s*/g, '')
		.trim();

async function loadGlossary() {
	const db = await mysql.createConnection({
		host: process.env.DB_HOST,
		user: process.env.DB_USERNAME,
		password: process.env.DB_PASSWORD,
		database: process.env.DB_NAME,
	});
	const [rows] = await db.query(
		'SELECT id, title, originalTitle, alternativeTitles, type, description, originalDescription FROM glossary_item',
	);
	await db.end();
	return new Map(
		rows.map((row) => [
			row.id,
			{
				...row,
				alternativeTitles: row.alternativeTitles ? String(row.alternativeTitles).split(',').filter(Boolean) : [],
			},
		]),
	);
}

function loadEnglish() {
	const book = JSON.parse(fs.readFileSync(path.join(WORK, '5etools', 'book-xphb.json'), 'utf8')).bookData[0].data;
	const read = (file) => JSON.parse(fs.readFileSync(path.join(WORK, '5etools', `${file}.json`), 'utf8'));
	const conditions = read('conditionsdiseases');
	const records = [
		...read('variantrules').variantrule,
		...read('actions').action,
		...conditions.condition,
		...(conditions.status || []),
		...read('senses').sense,
		...read('trapshazards').hazard,
	];
	const glossaryPages = new Map();
	for (const record of records.filter((item) => item.source === 'XPHB')) {
		glossaryPages.set(normTitle(record.name), record);
	}
	return {book, glossaryPages};
}

/** именованные узлы английской главы до третьего уровня — с номером страницы */
function englishNodes(chapter) {
	const out = [];
	const walk = (node, depth, page) => {
		if (!node || typeof node !== 'object') return;
		const named = (node.type === 'section' || node.type === 'entries') && node.name;
		const here = node.page || page;
		if (named && depth >= 1 && depth <= 3) out.push({name: node.name, depth, page: here, node});
		for (const child of node.entries || []) walk(child, named ? depth + 1 : depth, here);
	};
	walk(chapter, 0, chapter.page);
	return out;
}

/** выравнивание двух последовательностей уровней: совпадает уровень — пара, иначе пропуск */
function alignLevels(ru, en) {
	const n = ru.length;
	const m = en.length;
	const score = Array.from({length: n + 1}, () => new Int32Array(m + 1));
	for (let i = n - 1; i >= 0; i--) {
		for (let j = m - 1; j >= 0; j--) {
			const take = ru[i].level === en[j].depth ? score[i + 1][j + 1] + 1 : -1;
			score[i][j] = Math.max(take, score[i + 1][j], score[i][j + 1]);
		}
	}
	const pairs = new Map();
	let i = 0;
	let j = 0;
	while (i < n && j < m) {
		if (ru[i].level === en[j].depth && score[i][j] === score[i + 1][j + 1] + 1) {
			pairs.set(i, j);
			i++;
			j++;
		} else if (score[i + 1][j] >= score[i][j + 1]) i++;
		else j++;
	}
	return pairs;
}

/** русский раздел → английский узел: первые два уровня выравниваются, третий — по порядку внутри родителя */
function alignChapters(sections, english) {
	const result = new Map();
	for (const [chapter, index] of Object.entries(CHAPTER_BOOK_INDEX)) {
		const ru = sections.filter((s) => s.chapter === chapter && s.level >= 1 && s.level <= 2 && !/^Пример/.test(s.title));
		const en = englishNodes(english.book[index]).filter((n) => n.depth <= 2 && !/Example$/.test(n.name));
		for (const [i, j] of alignLevels(ru, en)) result.set(keyOf(ru[i]), en[j]);
		const top = sections.find((s) => s.chapter === chapter && s.level === 0);
		if (top) result.set(keyOf(top), {name: english.book[index].name, page: english.book[index].page, node: null});
		for (const parent of ru) {
			const match = result.get(keyOf(parent));
			if (!match?.node) continue;
			const children = sections.filter(
				(s) => s.chapter === chapter && s.level === parent.level + 1 && keyOf(s).startsWith(`${keyOf(parent)} > `),
			);
			const englishChildren = (match.node.entries || []).filter((e) => e && typeof e === 'object' && e.type === 'entries' && e.name);
			children.forEach((child, k) => {
				const node = englishChildren.length === children.length ? englishChildren[k] : null;
				result.set(keyOf(child), {name: node?.name || null, page: node?.page || match.page, node});
			});
		}
	}
	return result;
}

/** текст 5e.tools без тегов: {@condition Prone|XPHB} → Prone */
function englishText(value) {
	return String(value)
		.replace(/\{@\w+ ([^|}]*)(?:\|[^|}]*)?(?:\|([^}]*))?\}/g, (_, text, display) => display || text)
		.replace(/\{@\w+ ([^}]*)\}/g, '$1');
}

function englishMarkdown(node, level = 2) {
	if (node == null) return '';
	if (typeof node === 'string') return englishText(node);
	if (Array.isArray(node)) return node.map((child) => englishMarkdown(child, level)).filter(Boolean).join('\n');
	switch (node.type) {
		case 'list':
			return (node.items || [])
				.map((item) =>
					typeof item === 'string' ? `* ${englishText(item)}` : `* ${item.name ? `*${item.name}* ` : ''}${englishMarkdown(item.entries || item.entry || [], level)}`,
				)
				.join('\n');
		case 'table': {
			const rows = [node.colLabels || [], ...(node.rows || []).map((row) => (Array.isArray(row) ? row : row.row || []))].map((row) =>
				`| ${row.map((cell) => englishMarkdown(typeof cell === 'object' && cell.roll ? `${cell.roll.min}–${cell.roll.max}` : cell, level).replace(/\n/g, ' ')).join(' | ')} |`,
			);
			const width = (node.colLabels || []).length || 1;
			if (rows.length > 1) rows.splice(1, 0, `| ${Array.from({length: width}, () => '---').join(' | ')} |`);
			return `[table${node.caption ? ` caption="${englishText(node.caption)}"` : ''}]\n${rows.join('\n')}\n[/table]`;
		}
		case 'inset':
		case 'insetReadaloud':
			return `[inset]\n${node.name ? `# ${node.name}\n` : ''}${englishMarkdown(node.entries, level)}\n[/inset]`;
		case 'entries':
		case 'section': {
			const body = englishMarkdown(node.entries, level + 1);
			if (!node.name) return body;
			if (level >= 4) return `_*${node.name}.*_ ${body}`;
			return `${'#'.repeat(level)} ${node.name}\n${body}`;
		}
		case 'item':
			return `*${node.name}* ${englishMarkdown(node.entries || node.entry, level)}`;
		default:
			return node.entries ? englishMarkdown(node.entries, level) : '';
	}
}


/** «См. также «Лазание», «Плавание»» → ссылки на статьи */
function linkSeeAlso(text, byTitle) {
	return text.replace(/(См\. также )([^.\n]+)/g, (whole, lead, list) => {
		const linked = list.replace(/«([^«»{}]+)»/g, (quoted, title) => {
			const id = byTitle.get(normTitle(title));
			return id ? `{@rule ${id}, ${title}}` : quoted;
		});
		return lead + linked;
	});
}

function glossaryLinksToRules(text, ids) {
	return text.replace(/\{@(term|condition|action) ([\w-]+), ([^}]+)\}/g, (whole, kind, id, title) => {
		const target = TERM_ALIASES[id] || id;
		return ids.has(target) ? `{@rule ${target}, ${title}}` : whole;
	});
}

async function main() {
	const {sections, floating} = readAll();
	const glossary = await loadGlossary();
	const english = loadEnglish();
	const englishOf = alignChapters(sections, english);
	const byKey = new Map(sections.map((section) => [keyOf(section), section]));
	const floats = new Map(floating.map((item) => [item.story, item]));

	const articles = new Map(ARTICLES.map((article) => [article.id, {...article}]));
	const borrowed = new Set(ARTICLES.filter((article) => typeof article.glossary === 'string').map((article) => article.glossary));
	for (const [id, row] of glossary) {
		if (borrowed.has(id)) continue;
		if (!articles.has(id)) articles.set(id, {id});
		const article = articles.get(id);
		if (!article.parent && GLOSSARY_FAMILIES[row.type] && GLOSSARY_FAMILIES[row.type] !== id) article.parent = GLOSSARY_FAMILIES[row.type];
		if (Object.values(GLOSSARY_FAMILIES).includes(id)) article.family = true;
	}

	const claimed = new Map();
	for (const article of articles.values()) {
		for (const part of article.parts || []) {
			if (claimed.has(part)) throw new Error(`${part} взят и в ${claimed.get(part)}, и в ${article.id}`);
			if (!part.startsWith('inset:') && !part.startsWith('float:') && !byKey.has(part.replace(/!$/, ''))) throw new Error(`${article.id}: нет раздела ${part}`);
			claimed.set(part, article.id);
		}
	}

	const additions = new Map(ADDITIONS.map((item) => [item.id, item]));
	for (const item of ADDITIONS) {
		const article = articles.get(item.id);
		if (item.title) article.title = item.title;
		if (item.alt) article.alt = [...(article.alt || []), ...item.alt];
	}

	const byTitle = new Map();
	for (const article of articles.values()) {
		const row = glossary.get(typeof article.glossary === 'string' ? article.glossary : article.id);
		article.title = article.title || row?.title;
		article.en = article.en || row?.originalTitle;
		if (!article.title) throw new Error(`${article.id}: нет названия`);
		for (const title of [article.title, ...(article.alt || []), ...(row?.alternativeTitles || [])]) {
			if (!byTitle.has(normTitle(title))) byTitle.set(normTitle(title), article.id);
		}
	}
	const ids = new Set(articles.keys());

	const dictionary = (await loadDictionary()).filter((entry) => !['term', 'condition', 'action'].includes(entry.kind));
	for (const article of articles.values()) {
		const kind = article.parent === 'condition' ? 'condition' : article.parent === 'action' ? 'action' : 'term';
		const row = glossary.get(typeof article.glossary === 'string' ? article.glossary : article.id);
		for (const title of [article.title, ...(article.alt || []), ...(row?.alternativeTitles || [])]) {
			dictionary.push({kind, id: article.id, title, originalTitle: article.en});
		}
	}
	const dictionaries = {
		italic: buildIndex(dictionary.filter((entry) => entry.kind === 'spell' || entry.kind === 'magic-item')),
		plain: buildIndex(
			dictionary.filter((entry) => ['term', 'condition', 'action', 'skill', 'size', 'creatureType', 'feat'].includes(entry.kind)),
			{plain: true},
		),
	};

	const childrenOf = (section) =>
		sections.filter((s) => s.chapter === section.chapter && s.level === section.level + 1 && keyOf(s).startsWith(`${keyOf(section)} > `));

	function renderSection(section, depth, shallow = false) {
		const parts = [renderBlocks(section.blocks)];
		const english = englishOf.get(keyOf(section));
		const pages = english?.page ? [english.page] : [];
		const original = [];
		if (english?.node) original.push(englishMarkdown(english.node.entries.filter((e) => typeof e === 'string' || e.type !== 'entries' || !e.name), depth + 1));
		for (const child of shallow ? [] : childrenOf(section)) {
			if (claimed.has(keyOf(child))) continue;
			const rendered = renderSection(child, depth + 1);
			parts.push(`${'#'.repeat(depth + 1)} ${child.title}\n${rendered.text}`);
			pages.push(...rendered.pages);
			if (rendered.original) original.push(`${'#'.repeat(depth + 1)} ${englishOf.get(keyOf(child))?.name || child.title}\n${rendered.original}`);
		}
		return {text: parts.filter(Boolean).join('\n'), pages, original: original.filter(Boolean).join('\n')};
	}

	const report = [];
	const result = [];
	for (const article of articles.values()) {
		const row = glossary.get(typeof article.glossary === 'string' ? article.glossary : article.id);
		const useGlossary = row && article.glossary !== false && row.description;
		const pieces = [];
		const originals = [];
		const pages = new Set();
		if (useGlossary) {
			pieces.push(row.description.trim());
			if (row.originalDescription) originals.push(row.originalDescription.trim());
			const name = normTitle(row.originalTitle);
			const page = (english.glossaryPages.get(name) || english.glossaryPages.get(name.replace(/ed$/, 'e')) || english.glossaryPages.get(`${name}d`))?.page;
			if (page) pages.add(page);
		}
		for (const page of article.pages || []) pages.add(page);
		if (article.intro) pieces.push(article.intro);
		(article.parts || []).forEach((part, index) => {
			const alone = index === 0 && !pieces.length;
			if (part.startsWith('inset:') || part.startsWith('float:')) {
				const item = floats.get(part.slice(part.indexOf(':') + 1));
				if (!item) throw new Error(`${article.id}: нет ${part}`);
				if (item.page) pages.add(item.page);
				const inset = item.blocks.find((block) => block.type === 'inset');
				if (inset && alone) pieces.push(renderBlocks(inset.blocks));
				else pieces.push(renderBlocks(item.blocks));
				return;
			}
			const section = byKey.get(part.replace(/!$/, ''));
			const rendered = renderSection(section, 2, part.endsWith('!'));
			rendered.pages.forEach((page) => pages.add(page));
			const sameTitle = normTitle(section.title) === normTitle(article.title) || index === 0;
			pieces.push(sameTitle && (alone || index === 0) ? rendered.text : `## ${section.title}\n${rendered.text}`);
		});

		const addition = additions.get(article.id) || {};
		const extra = {prepend: (addition.prepend || []).join('\n'), append: ''};
		const appended = [];
		for (const key of addition.append || []) {
			const section = byKey.get(key);
			if (!section) throw new Error(`${article.id}: нет раздела ${key}`);
			const rendered = renderSection(section, 2);
			rendered.pages.forEach((page) => pages.add(page));
			appended.push(`## ${section.title}\n${rendered.text}`);
		}
		if (addition.example) {
			const section = byKey.get(addition.example);
			if (!section) throw new Error(`${article.id}: нет раздела ${addition.example}`);
			const rendered = renderSection(section, 2);
			rendered.pages.forEach((page) => pages.add(page));
			const notes = (addition.notes || []).map((story) => {
				const item = floats.get(story);
				if (!item) throw new Error(`${article.id}: нет врезки ${story}`);
				if (item.page) pages.add(item.page);
				return renderBlocks(item.blocks);
			});
			appended.push(`## ${section.title}\n${rendered.text}`);
			if (notes.length) appended.push(`[inset]\n# Комментарии к примеру\n${notes.join('\n')}\n[/inset]`);
		}
		extra.append = appended.join('\n');

		let description = pieces.filter(Boolean).join('\n');
		const clean = (text) => {
			if (!text) return text;
			let out = text;
			for (const [id, from, to] of FIXES) if (id === article.id) out = out.split(from).join(to);
			out = dropChapterReferences(out);
			out = linkSeeAlso(out, byTitle);
			const leads = [];
			out = out.replace(/(^|\n)(_\*[^*\n]+\*_)/g, (whole, start, lead) => `${start}\u0000${leads.push(lead) - 1}\u0000`);
			out = markupText(out, dictionaries, null);
			out = out.replace(/\u0000(\d+)\u0000/g, (whole, index) => leads[Number(index)]);
			return glossaryLinksToRules(out, ids);
		};
		for (const [id, from] of FIXES) {
			if (id !== article.id) continue;
			if (![description, extra.prepend, extra.append].some((text) => text.includes(from))) report.push(`${article.id}: правка не нашла «${from.slice(0, 60)}»`);
		}
		description = onePerTarget(clean(description), article.id);
		extra.prepend = clean(extra.prepend);
		extra.append = clean(extra.append);

		const leftovers = description.match(/[^.\n]*(?:глав[аеуы]? \d|в главе|приложени[еи] [А-Г]|глоссари)[^.\n]*/gi);
		if (leftovers) report.push(`${article.id}: ${leftovers.map((line) => line.trim()).join(' | ')}`);

		const summarySource = useGlossary ? glossaryLinksToRules(row.description, ids) : description;
		const tags = article.tags || FAMILY_TAGS[article.parent] || DEFAULT_TAGS[article.id] || ['basics'];
		result.push({
			id: article.id,
			title: article.title,
			originalTitle: article.en || '',
			alternativeTitles: [...new Set([...(row?.alternativeTitles || []), ...(article.alt || [])])],
			parentId: article.parent || null,
			tags,
			summary: onePerTarget(dropChapterReferences(firstParagraph(summarySource)), article.id),
			description,
			prepend: extra.prepend || null,
			append: extra.append || null,
			originalDescription: originals.filter(Boolean).join('\n') || null,
			source: [...pages].sort((a, b) => a - b).map((page) => ({book: BOOK, page})),
		});
	}

	const unclaimed = sections.filter(
		(s) => ['1', '2', '6', '7'].includes(s.chapter) && s.level && !claimed.has(keyOf(s)) && ![...claimed.keys()].some((key) => keyOf(s).startsWith(`${key} > `)),
	);

	fs.mkdirSync(OUT, {recursive: true});
	fs.writeFileSync(path.join(OUT, 'rules.json'), JSON.stringify(result, null, '\t'));
	const preview = result
		.sort((a, b) => a.title.localeCompare(b.title, 'ru'))
		.map((rule) => `# ${rule.title} (${rule.id})\n> ${rule.parentId ? `семейство: ${rule.parentId}; ` : ''}метки: ${rule.tags.join(', ')}; стр. ${rule.source.map((s) => s.page).join(', ')}\n> кратко: ${rule.summary}\n\n${rule.description}\n`)
		.join('\n---\n\n');
	fs.writeFileSync(path.join(OUT, 'preview.md'), preview);
	fs.writeFileSync(path.join(OUT, 'report.txt'), [`статей: ${result.length}`, '', 'отсылки, оставшиеся в тексте:', ...report, '', 'разделы глав без статьи:', ...unclaimed.map(keyOf)].join('\n'));
	console.log(`статей: ${result.length}, без страниц: ${result.filter((r) => !r.source.length).map((r) => r.id).join(', ') || 'нет'}`);
	console.log(`отсылки к главам остались в ${report.length} статьях, разделов без статьи: ${unclaimed.length}`);
}

main().catch((error) => {
	console.error(error);
	process.exitCode = 1;
});

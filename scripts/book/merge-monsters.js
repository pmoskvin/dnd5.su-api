const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {englishFeatureName} = require('./terms');

const ORDER = ['Feature', 'Action', 'BonusAction', 'Reaction', 'LegendaryAction'];
const SECTIONS = {
	действия: 'Action',
	'бонусные действия': 'BonusAction',
	'ответные действия': 'Reaction',
	реакции: 'Reaction',
	'легендарные действия': 'LegendaryAction',
	'действия в логове': 'Lair',
};
const SPELL_LINE = new RegExp('^(неограниченно|по желанию|[0-9]+ *(в день|/день)( каждое| каждый)?)$', 'i');
const NBSP = new RegExp(String.fromCharCode(160), 'g');
const NUMBERS = new RegExp('[0-9]+(?:d[0-9]+)?', 'g');
const EMPHASIS_BOLD = new RegExp('[*]([^*]+)[*]', 'g');
const EMPHASIS_ITALIC = new RegExp('_([^_]+)_', 'g');
const EXTENSION = new RegExp('[.][^.]+' + String.fromCharCode(36));
const SENSES_LABEL = new RegExp('Восприятие|Чувства', 'i');
const SPEED_LABEL = new RegExp('Скорость', 'i');
const NOTE_BY_NUMBER = new RegExp('([0-9]+)[^,;(]*[(]([^)]+)[)]', 'g');
const AC_LABEL = new RegExp('Класс брони|КБ', 'i');
const BRACKETS_TEXT = new RegExp('[(]([^)]+)[)]');
const BRACKETS = new RegExp(' [(][^)]*[)]');

function collectStatblocks(chapters) {
	const blocks = [];
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if (node.type === 'statblock' && node.name) blocks.push(node);
		for (const key of Object.keys(node)) walk(node[key]);
	})(chapters.map((c) => c.content));
	return blocks;
}

function abilityValues(block) {
	return block.abilities.map((a) => parseInt(String(a.value).trim(), 10));
}

/** «Класс брони: 11 (кожаный доспех)» — примечание к КБ по-русски, из вёрстки */
function acNoteOf(block) {
	const ac = block.defense.find((d) => AC_LABEL.test(d.label || ''));
	if (!ac) return null;
	const note = String(ac.value).match(BRACKETS_TEXT);
	return note ? note[1].trim() : null;
}

function hpOf(block) {
	const hp = block.defense.find((d) => /ПЗ|Хиты|Очки здоровья/i.test(d.label || ''));
	return hp ? parseInt(hp.value, 10) : null;
}

function russianFeatures(block, englishFeatures) {
	const traitCount = englishFeatures.filter((f) => f.type === 'Feature').length;
	const features = [];
	let unnamed = 0;
	for (const section of block.sections) {
		const sectionType = section.name ? SECTIONS[section.name.trim().toLowerCase()] : null;
		for (const entry of section.entries) {
			if (typeof entry === 'string') {
				const previous = features[features.length - 1];
				if (previous) previous.description += ' ' + entry;
				continue;
			}
			if (SPELL_LINE.test(String(entry.name).replace(NBSP, ' ').trim())) {
				const previous = features[features.length - 1];
				if (previous) {
					previous.description += ` *${entry.name}* ${entry.entry}`;
					continue;
				}
			}
			let type = sectionType;
			if (!type) {
				const name = englishFeatureName(entry.name);
				const known = name && englishFeatures.find((f) => f.originalTitle.replace(BRACKETS, '') === name);
				type = known ? known.type : unnamed < traitCount ? 'Feature' : 'Action';
				if (!known) unnamed += 1;
			}
			features.push({type, title: entry.name, description: entry.entry});
		}
	}
	return features;
}

/** в блоке параметров разметку не ставим: «Попадание», «Атака оружием…» сайт выделяет сам */
function stripEmphasis(text) {
	return String(text || '').replace(EMPHASIS_BOLD, '$1').replace(EMPHASIS_ITALIC, '$1');
}

/** примечания к чувствам и скорости берём из книги: в бестиарии 5e.tools они по-английски */
function notesByNumber(block, label) {
	const line = [...block.details, ...block.defense].find((pair) => label.test(pair.label || '') || label.test(pair.value || ''));
	const notes = new Map();
	if (!line) return notes;
	for (const match of String(line.value).matchAll(NOTE_BY_NUMBER)) notes.set(match[1], match[2].trim());
	return notes;
}

function withRussianNotes(values, notes) {
	if (!values || !notes.size) return values;
	return values.map((value) => {
		const number = String(value.value || '').match(/[0-9]+/);
		const note = number && notes.get(number[0]);
		return note ? {...value, note} : value;
	});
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

function attachEnglish(features, englishFeatures) {
	const byType = new Map();
	for (const feature of englishFeatures) {
		if (!byType.has(feature.type)) byType.set(feature.type, []);
		byType.get(feature.type).push(feature);
	}

	const result = features.map((feature) => ({...feature, english: null}));
	for (const [type, list] of byType) {
		const mine = result.filter((f) => f.type === type);
		const free = new Set(list);
		for (const feature of mine) {
			const name = englishFeatureName(feature.title);
			if (!name) continue;
			const english = list.find((e) => free.has(e) && e.originalTitle.replace(BRACKETS, '') === name);
			if (!english) continue;
			feature.english = english;
			free.delete(english);
		}
		const scored = [];
		for (const feature of mine) {
			if (feature.english) continue;
			for (const english of list) scored.push({feature, english, score: similarity(feature.description, english.originalDescription)});
		}
		scored.sort((a, b) => b.score - a.score);
		for (const pair of scored) {
			if (pair.score <= 0 || pair.feature.english || !free.has(pair.english)) continue;
			pair.feature.english = pair.english;
			free.delete(pair.english);
		}
		if (mine.length === 1 && free.size === 1) {
			mine[0].english = [...free][0];
			free.clear();
		}
	}

	return result.map((feature) => ({
		type: feature.type,
		title: feature.title,
		description: stripEmphasis(feature.description),
		originalTitle: feature.english ? feature.english.originalTitle : null,
		originalDescription: feature.english ? feature.english.originalDescription : null,
		actionType: feature.english ? feature.english.actionType : feature.type === 'Action' ? 'Other' : null,
	}));
}

function matchMonsters(blocks, monsters) {
	const pairs = [];
	const used = new Set();
	for (const block of blocks) {
		const abilities = abilityValues(block);
		const hp = hpOf(block);
		const monster =
			monsters.find((m) => {
				if (used.has(m.id)) return false;
				const stats = [m.str, m.dex, m.con, m.int, m.wis, m.cha];
				return abilities.length === 6 && stats.every((v, i) => v === abilities[i]);
			}) ||
			monsters.find((m) => !used.has(m.id) && hp !== null && parseInt(m.hp, 10) === hp);
		if (monster) used.add(monster.id);
		pairs.push({block, monster});
	}
	const leftBlocks = pairs.filter((p) => !p.monster);
	const leftMonsters = monsters.filter((m) => !used.has(m.id));
	if (leftBlocks.length === 1 && leftMonsters.length === 1) {
		leftBlocks[0].monster = leftMonsters[0];
		used.add(leftMonsters[0].id);
	}
	return pairs;
}

const STATBLOCK_REF = new RegExp('^[{]@statblock ([^}]+)[}]' + String.fromCharCode(36));
const NL_MARKER = String.fromCharCode(10) + String.fromCharCode(10);

function imageOf(node) {
	return {
		path: node.href.path,
		name: node.href.path.split('/').pop().replace(EXTENSION, ''),
		title: node.title || null,
		credit: node.credit || null,
		width: node.width || null,
		height: node.height || null,
	};
}

function sameName(file, id) {
	// имя файла бестиария повторяет название на 5e.tools: «mutates-1» — картинка всех мутантов
	const tail = file.split(String.fromCharCode(46)).pop().replace(new RegExp(String.fromCharCode(45) + '[0-9]+' + String.fromCharCode(36)), '');
	const single = tail.endsWith(String.fromCharCode(115)) ? tail.slice(0, -1) : tail;
	return [tail, single].some((name) => id === name || id.endsWith(String.fromCharCode(45) + name));
}

function plainName(name) {
	return String(name || '').toLowerCase().split(String.fromCharCode(1105)).join(String.fromCharCode(1077)).trim();
}

/**
 * Описание и картинки чудовища берутся из раздела книги, где стоит его блок параметров:
 * абзацы раздела — описание, а картинка достаётся тому блоку, после которого она стоит.
 * Раздел бестиария часто назван именем чудовища, поэтому по имени ищется и запасной вариант.
 */
/** картинки самого раздела: без тех, что стоят после блока параметров вложенного чудовища */
function sectionImages(node) {
	const images = [];
	let afterRef = false;
	for (const entry of node.entries) {
		if (typeof entry === 'string') { if (STATBLOCK_REF.test(entry.trim())) afterRef = true; continue; }
		if (!afterRef && entry && entry.type === 'image' && entry.href && entry.href.path) images.push(imageOf(entry));
	}
	return images;
}

/** к найденным картинкам добавляются заданные вручную: из текста приключения, где чудовище нарисовано */
function withArtwork(images, wanted, byFile) {
	if (!wanted || !wanted.length) return images;
	const result = [...images];
	for (const name of wanted) {
		const image = byFile.find((item) => item.name === name);
		if (image && !result.some((item) => item.path === image.path)) result.push(image);
	}
	return result;
}

function collectMedia(chapters, bestiaryOrder) {
	const media = new Map();
	const byName = new Map();
	const byFile = [];

	const walk = (node, inherited = [], fromBestiary = false) => {
		if (Array.isArray(node)) return node.forEach((item) => walk(item, inherited, fromBestiary));
		if (!node || typeof node !== 'object') return;

		if (Array.isArray(node.entries)) {
			const paragraphs = [];
			const refs = [];
			const loose = [];
			let current = null;

			for (const entry of node.entries) {
				if (typeof entry === 'string') {
					const found = entry.trim().match(STATBLOCK_REF);
					if (found) {
						current = {id: found[1].trim(), images: []};
						refs.push(current);
						continue;
					}
					paragraphs.push(entry);
					continue;
				}
				if (entry && entry.type === 'image' && entry.href && entry.href.path) {
					(current ? current.images : loose).push(imageOf(entry));
				}
			}

			const description = paragraphs.join(NL_MARKER);
			// раздел, названный именем чудовища, описывает его и в приключении: «Воплощение Илвааша»
			if (node.name) byName.set(plainName(node.name), {description, images: [...loose, ...refs.flatMap((ref) => ref.images)]});
			for (const ref of refs) {
				// описание берём только из бестиария: в приключении рядом с блоком лежит текст комнаты
				const text = fromBestiary ? description : '';
				const images = ref.images.length ? ref.images : refs.length === 1 && loose.length ? loose : inherited;
				const previous = media.get(ref.id);
				if (previous && !previous.description && text) previous.description = text;
				if (previous) previous.images = previous.images.length ? previous.images : images;
				else media.set(ref.id, {description: text, images});
			}
		}

		if (node.type === 'image' && node.href && node.href.path) byFile.push(imageOf(node));
		// картинка общего раздела достаётся и вложенным чудовищам: «Мутанты», «Пепельники»
		const nested = Array.isArray(node.entries) ? sectionImages(node) : inherited;
		for (const key of Object.keys(node)) walk(node[key], nested, fromBestiary);
	};

	// описание чудовища берётся из главы-бестиария: там у каждого свой заголовок и свой текст
	const bestiary = chapters.filter((chapter) => chapter.order === bestiaryOrder);
	const rest = chapters.filter((chapter) => chapter.order !== bestiaryOrder);
	bestiary.forEach((chapter) => walk(chapter.content, [], true));
	rest.forEach((chapter) => walk(chapter.content));
	return {media, byName, byFile};
}
function replaceStatblocks(chapters, links) {
	const walk = (node) => {
		if (Array.isArray(node)) return node.map(walk);
		if (!node || typeof node !== 'object') return node;
		if (node.type === 'statblock') {
			const id = links.get(node);
			if (id) return `{@statblock ${id}}`;
			if (node.name) return node;
			const entries = node.sections
				.flatMap((section) => section.entries)
				.map((entry) => (typeof entry === 'string' ? entry : {type: 'entries', name: entry.name, entries: [entry.entry]}));
			return {type: 'entries', page: node.page, entries};
		}
		const copy = {};
		for (const key of Object.keys(node)) copy[key] = walk(node[key]);
		return copy;
	};
	return walk(chapters);
}

function main() {
	const book = ensureDirs(loadBook());
	const chapters = JSON.parse(fs.readFileSync(book.ruFile, 'utf8'));
	const monsters = JSON.parse(fs.readFileSync(path.join(book.out, 'monsters-en.json'), 'utf8'));
	const blocks = collectStatblocks(chapters);
	const pairs = matchMonsters(blocks, monsters);

	const merged = [];
	const problems = [];
	for (const {block, monster} of pairs) {
		if (!monster) {
			problems.push(`нет пары в бестиарии: ${block.name} (стр. ${block.page})`);
			continue;
		}
		const features = attachEnglish(russianFeatures(block, monster.features), monster.features);
		const withoutEnglish = features.filter((f) => !f.originalTitle).length;
		const withoutRussian = monster.features.length - features.filter((f) => f.originalTitle).length;
		if (withoutEnglish || withoutRussian) {
			problems.push(
				`${block.name} / ${monster.originalTitle}: без английского ${withoutEnglish}, без русского ${withoutRussian}`,
			);
		}
		merged.push({
			...monster,
			title: block.name,
			acNote: acNoteOf(block) || monster.acNote,
			senses: withRussianNotes(monster.senses, notesByNumber(block, SENSES_LABEL)),
			speed: withRussianNotes(monster.speed, notesByNumber(block, SPEED_LABEL)),
			page: block.page,
			source: [{book: book.id, page: block.page}],
			features,
		});
	}

	const links = new Map();
	const linkList = [];
	for (const {block, monster} of pairs) {
		if (!monster) continue;
		links.set(block, monster.id);
		linkList.push({page: block.page, name: block.name, id: monster.id});
	}
	fs.writeFileSync(path.join(book.out, 'statblock-links.json'), JSON.stringify(linkList, null, '	'), 'utf8');
	const linked = replaceStatblocks(chapters, links);
	fs.writeFileSync(book.ruLinkedFile, JSON.stringify(linked, null, '	'), 'utf8');

	const {media, byName, byFile} = collectMedia(linked, book.bestiary);
	const artwork = (book.artwork && book.artwork.monsters) || {};
	// описания уникальных злодеев и союзников: их блоки стоят в главах, а раздела с их именем нет
	const manual = (book.descriptions && book.descriptions.monsters) || {};
	for (const monster of merged) {
		const found = media.get(monster.id) || {};
		const named = byName.get(plainName(monster.title)) || {};
		const description = found.description || named.description || manual[monster.id];
		if (description) monster.description = description;
		const images = [...(found.images || []), ...(named.images || [])].filter((image) => image.path);
		// в бестиарии картинки съезжают на соседний раздел, поэтому чужую по имени отбрасываем
		const own = images.filter(
			(image) =>
				sameName(image.name, monster.id) ||
				!merged.some((other) => other.id !== monster.id && sameName(image.name, other.id)),
		);
		// имя файла повторяет название чудовища на 5e.tools — по нему и ищем, если рядом ничего нет
		const automatic = own.length ? own : byFile.filter((image) => sameName(image.name, monster.id));
		monster.images = withArtwork(automatic, artwork[monster.id], byFile);
	}
	const unknownArt = Object.entries(artwork)
		.filter(([id]) => !merged.some((monster) => monster.id === id))
		.map(([id]) => id);
	if (unknownArt.length) console.log(`картинки заданы для чудовищ не из этой книги: ${unknownArt.join(', ')}`);

	const missing = monsters.filter((m) => !merged.some((x) => x.id === m.id));
	fs.writeFileSync(path.join(book.out, 'monsters.json'), JSON.stringify(merged, null, '\t'), 'utf8');
	console.log(`сопоставлено: ${merged.length} из ${blocks.length} блоков вёрстки и ${monsters.length} записей бестиария`);
	if (missing.length) console.log(`нет блока в вёрстке: ${missing.map((m) => m.originalTitle).join(', ')}`);
	for (const problem of problems) console.log(problem);
}

if (require.main === module) main();

module.exports = {collectStatblocks, matchMonsters, russianFeatures, attachEnglish};

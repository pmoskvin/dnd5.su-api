/**
 * Приложение Г «Проклятия Страда»: текст идёт одним потоком, а блоки параметров стоят своими фреймами,
 * и по порядку вёрстки блок попадает в соседний раздел. Поэтому блок и портрет разносятся по разделам
 * с тем же названием (`place`, перед merge-monsters), а описание чудовища собирается из его раздела
 * целиком, вместе с подзаголовками и врезными заголовками (`describe`, после него).
 *
 *   node scripts/book/books/cos-post.js place
 *   node scripts/book/books/cos-post.js describe
 */
const fs = require('fs');
const path = require('path');

const {loadBook} = require('../config');
const LETTERS = require('./cos-letters');

const book = loadBook('cos');
const plain = (text) => String(text || '').replace(/[\s ​]+/g, ' ').trim().toLowerCase();

function namedSections(root) {
	const found = new Map();
	(function walk(node) {
		if (Array.isArray(node)) return node.forEach(walk);
		if (!node || typeof node !== 'object') return;
		if ((node.type === 'section' || node.type === 'entries') && node.name && !node.inline) found.set(plain(node.name), node);
		if (node.entries) walk(node.entries);
	})(root.entries);
	return found;
}

function detachAll(root, test) {
	const taken = [];
	(function walk(node) {
		if (!node || !Array.isArray(node.entries)) return;
		node.entries = node.entries.filter((entry) => {
			if (entry && typeof entry === 'object' && test(entry)) {
				taken.push(entry);
				return false;
			}
			walk(entry);
			return true;
		});
	})(root);
	return taken;
}

/** страницы памяток стоят в вёрстке подряд, а на сайте — каждая под своим заголовком */
const HANDOUTS = {
	'Приглашение Страда': ['211-f2'],
	'Отрывки из «Тома Страда»': ['212-f3', '213-f4'],
	'Дневник Рудольфа ван Рихтена': ['214-f5', '215-f6'],
};

function placeHandouts(root) {
	const sections = namedSections(root);
	const images = detachAll(root, (entry) => entry.type === 'image');
	const named = (name) => images.find((image) => image.href.path.endsWith(`/${name}.webp`));
	for (const [title, names] of Object.entries(HANDOUTS)) {
		sections.get(plain(title)).entries = names.map((name) => ({...named(name), side: undefined}));
	}
	for (const image of images) {
		if (!Object.values(HANDOUTS).flat().some((name) => image.href.path.endsWith(`/${name}.webp`))) {
			for (const section of sections.values()) if (section.page === image.page && !section.entries.length) section.entries.push(image);
		}
	}
	for (const [title, lines] of Object.entries(LETTERS)) sections.get(plain(title)).entries.push(...lines);
}

function place() {
	const chapters = JSON.parse(fs.readFileSync(book.ruFile, 'utf8'));
	const root = chapters.find((chapter) => chapter.order === book.bestiary).content;
	const sections = namedSections(root);
	// общий портрет Изека, Казимира и Патрины: три подписи на одной картинке
	const izek = detachAll(root, (entry) => entry.type === 'image' && entry.href.path.includes('636623996907006468'))[0];
	sections.get(plain('Изек Стразни')).entries.unshift(izek);
	for (const block of detachAll(root, (entry) => entry.type === 'statblock' && entry.name)) {
		const section = sections.get(plain(block.name));
		if (!section) throw new Error(`нет раздела для блока ${block.name}`);
		section.entries.push(block);
	}
	// названия свойств древесника уточнены; заменой по тексту их не взять, «ветка» встречается и в главах
	const blight = sections.get(plain('Древесник')).entries.find((entry) => entry.type === 'statblock');
	const NAMES = {Ветка: 'Ветвь', 'Цепкий корень': 'Хватающий корень'};
	for (const part of blight.sections) for (const entry of part.entries) if (NAMES[entry.name]) entry.name = NAMES[entry.name];
	for (const image of detachAll(root, (entry) => entry.type === 'image' && sections.has(plain(entry.title)))) {
		sections.get(plain(image.title)).entries.unshift(image);
	}
	placeHandouts(chapters.find((chapter) => chapter.order === 24).content);
	fs.writeFileSync(book.ruFile, JSON.stringify(chapters, null, '\t'), 'utf8');
}

/** разметка описаний как у остальных записей: абзацы одним переводом строки, подзаголовки — ##### */
function sectionText(entries) {
	const lines = [];
	for (const entry of entries || []) {
		if (typeof entry === 'string') {
			if (!entry.startsWith('{@')) lines.push(entry);
		} else if (entry.type === 'list') {
			lines.push(...entry.items.map((item) => `* ${typeof item === 'string' ? item : item.entry}`));
		} else if (entry.type === 'table') {
			lines.push(`[table]\n${entry.entry}\n[/table]`);
		} else if (entry.inline) {
			const [first, ...rest] = entry.entries;
			lines.push(`*_${entry.name}_* ${typeof first === 'string' ? first : ''}`.trim(), ...sectionText(rest));
		} else if (entry.name && entry.entries) {
			lines.push(`##### ${entry.name}`, ...sectionText(entry.entries));
		}
	}
	return lines;
}

/** примечания к языкам на 5e.tools по-английски, русские — из строки «Языки» блока */
const LANGUAGES = {
	wereraven: [{name: 'Common', note: 'не может говорить в форме ворона'}],
	'guardian-portrait': [{name: 'Common'}, {name: 'плюс до двух других языков'}],
	'phantom-warrior': [{name: 'все языки, которые знал при жизни'}],
};

function describe() {
	const file = path.join(book.out, 'monsters.json');
	const monsters = JSON.parse(fs.readFileSync(file, 'utf8'));
	const chapters = JSON.parse(fs.readFileSync(book.ruFile, 'utf8'));
	const sections = namedSections(chapters.find((chapter) => chapter.order === book.bestiary).content);
	for (const monster of monsters) {
		const section = sections.get(plain(monster.title));
		if (!section) throw new Error(`нет раздела для ${monster.title}`);
		monster.description = sectionText(section.entries).join('\n');
		// картинки привязывает cos-art.js: соседство в приложении ничего не значит
		monster.images = [];
		if (LANGUAGES[monster.id]) monster.languages = LANGUAGES[monster.id];
		// в данных VRGR мировоззрения нет, в книге оно указано
		if (monster.id === 'wereraven') monster.alignment = ['L', 'G'];
	}
	fs.writeFileSync(file, JSON.stringify(monsters, null, '\t'), 'utf8');
	console.log(monsters.map((monster) => `${monster.id} ${monster.description.length}`).join(', '));
}

({place, describe})[process.argv[2]]();

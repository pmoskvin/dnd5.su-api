const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {toId, entriesToText} = require('./monsters');

const RARITY = {
	common: 'C',
	uncommon: 'U',
	rare: 'R',
	'very rare': 'VR',
	legendary: 'L',
	artifact: 'A',
	varies: 'V',
	none: 'N',
	unknown: 'UK',
	'unknown (magic)': 'UKM',
};

const TYPE = {
	M: 'W',
	R: 'W',
	A: 'G',
	LA: 'ARM',
	MA: 'ARM',
	HA: 'ARM',
	S: 'ARM',
	P: 'P',
	RG: 'RG',
	ST: 'ST',
	WD: 'WD',
	RD: 'RD',
	SCF: 'SCF',
	SC: 'SC',
	T: 'T',
	G: 'G',
};

const RU_RARITY = [
	{stem: 'крайне редк', code: 'VR'},
	{stem: 'легендарн', code: 'L'},
	{stem: 'артефакт', code: 'A'},
	{stem: 'необычн', code: 'U'},
	// «различной редкости» — у предмета с разновидностями; ищется раньше «редк», иначе станет редким
	{stem: 'различн', code: 'V'},
	{stem: 'редк', code: 'R'},
	{stem: 'обычн', code: 'C'},
];

const RU_TYPE = [
	{stem: 'чудесный предмет', code: 'wondrous'},
	{stem: 'зелье', code: 'P'},
	{stem: 'посох', code: 'ST'},
	{stem: 'жезл', code: 'WD'},
	{stem: 'скипетр', code: 'RD'},
	{stem: 'кольцо', code: 'RG'},
	{stem: 'оружие', code: 'M'},
	{stem: 'доспех', code: 'ARM'},
	{stem: 'свиток', code: 'SC'},
];

function itemType(raw) {
	if (!raw) return null;
	const code = String(raw).split('|')[0];
	return TYPE[code] || code;
}

function convert(items, book) {
	// у альманаха свой код книги, а в 5e.tools предметы лежат под кодами приключений
	const sources = new Set(book.englishBooks || [book.id]);
	// переизданные предметы из других книг (Дьявольская сбруя из MTF в приложении BGDIA)
	const extraNames = new Set(book.extraItemNames || []);
	return items
		.filter((item) => sources.has(item.source) || extraNames.has(item.name))
		.map((item) => ({
			id: toId(item.name),
			originalTitle: item.name,
			type: itemType(item.type),
			rarity: RARITY[item.rarity] || null,
			wondrous: item.wondrous ? 1 : 0,
			reqAttune: item.reqAttune ? 1 : 0,
			reqAttuneText: typeof item.reqAttune === 'string' ? item.reqAttune : null,
			weight: item.weight ?? null,
			page: item.page,
			source: [{book: book.id, page: item.page}],
			originalDescription: entriesToText(item.entries),
			numbers: entriesToText(item.entries),
		}));
}

if (require.main === module) {
	const book = ensureDirs(loadBook());
	const source = JSON.parse(fs.readFileSync(path.join(book.work, 'items-5e.json'), 'utf8'));
	const items = convert(source.item, book);
	// варианты без записи в 5e.tools (Оружие пламени преисподней) — карточка пишется руками
	if (book.extraItemRecords) items.push(...book.extraItemRecords);
	fs.writeFileSync(path.join(book.out, 'items-en.json'), JSON.stringify(items, null, '\t'), 'utf8');
	console.log(`предметов: ${items.length}`);
}

module.exports = {convert, RU_RARITY, RU_TYPE, RARITY};

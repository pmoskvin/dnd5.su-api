const fs = require('fs');
const path = require('path');

const {loadBook, ensureDirs} = require('./config');
const {loadDictionary} = require('./markup-dictionary');
const {markupText, buildIndex} = require('./markup');

/**
 * Разметка описаний и свойств записей monsters.json/items.json тем же словарём,
 * что и markup.js для глав книги. В OCR-тексте нет начертания вёрстки,
 * поэтому размечается обычный текст (термины, состояния, навыки, чудовища).
 * Ссылка на саму запись не ставится — такие ссылки разворачиваются обратно в текст.
 */

// Заведомо ложные срабатывания стеммера в текстах WDH/BGDIA: [id записи, текст ссылки]
const DENY = [
	[/^dao$/, /./], // «до», «да», «Д», «ду» — обрывки слов и кубов, а не гений дао
	[/^elk$/, /^((?!лос).)*$/i], // лось; «л», «Лей» (Лейраль), «ли» — нет
	[/^lion$/, /^левую/i], // «левую руку»
	[/^pony$/, /^понят/i], // «понять»
	[/^constrictor-snake$/, /^удал/i], // «удалось»
	[/^priest-acolyte$/, /^дроу/i],
	[/^imprisonment$/, /./], // «заключить сделку» — не заклинание
	[/^contagion$/, /^болезн/i],
	[/^guards-and-wards$/, /^страж/i], // городские стражи, не заклинание
	[/^wave$/, /^волн/i], // водная волна, не трезубец
	[/^whelm$/, /^прибав/i],
	[/^keen-mind$/, /./], // «острый ум» в описании — не черта
	[/^harper-agent$/, /./], // «агенты Арфистов» — члены фракции, не черта
	[/^commune$/, /^общен/i], // «в общении с» — не заклинание
	[/^defender$/, /^защитн/i], // телохранители, не меч Защитник
	[/^charmed$/, /^обворож/i], // «обворожить» — не состояние «очарован»
	[/^dim-light$/, /^тускло свети/i], // «тускло светится» — глагол, не освещение
];

function clean(text) {
	return text.replace(/\{@([a-z-]+) ([a-z0-9-]+), ([^}]*)\}/g, (link, kind, id, phrase) =>
		DENY.some(([idRule, textRule]) => idRule.test(id) && textRule.test(phrase)) ? phrase : link,
	);
}

function unself(text, id) {
	if (!id) return text;
	const escaped = id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
	return text.replace(new RegExp('{@\\S+ ' + escaped + ', ([^}]*)}', 'g'), '$1');
}

async function main() {
	const book = ensureDirs(loadBook());
	const entries = await loadDictionary();
	const counters = new Map();
	const dictionaries = {
		bold: buildIndex(entries.filter((entry) => entry.kind === 'monster')),
		italic: buildIndex(entries.filter((entry) => entry.kind === 'spell' || entry.kind === 'magic-item')),
		plain: buildIndex(entries, {plain: true}),
	};
	const mark = (text, self) => (text ? unself(clean(markupText(text, dictionaries, counters)), self) : text);

	const monstersFile = path.join(book.out, 'monsters.json');
	if (fs.existsSync(monstersFile)) {
		const monsters = JSON.parse(fs.readFileSync(monstersFile, 'utf8'));
		for (const monster of monsters) {
			monster.description = mark(monster.description, monster.id);
			for (const feature of monster.features || []) feature.description = mark(feature.description, monster.id);
		}
		fs.writeFileSync(monstersFile, JSON.stringify(monsters, null, '\t'), 'utf8');
	}

	const itemsFile = path.join(book.out, 'items.json');
	if (fs.existsSync(itemsFile)) {
		const items = JSON.parse(fs.readFileSync(itemsFile, 'utf8'));
		// у extraItems описание написано руками в конфиге — не размечаем повторно
		const manual = new Set((book.extraItems || []).map((item) => item.id));
		for (const item of items) {
			if (!manual.has(item.id)) item.description = mark(item.description, item.id);
		}
		fs.writeFileSync(itemsFile, JSON.stringify(items, null, '\t'), 'utf8');
	}

	console.log(`словарь: ${entries.length} названий`);
	console.log([...counters].sort((a, b) => b[1] - a[1]).map(([kind, count]) => `${kind}: ${count}`).join('\n') || 'ничего не размечено');
}

main().catch((error) => {
	console.error(error.message);
	process.exitCode = 1;
});

const {loadBook, ensureDirs} = require('./config');
const {readStories, paragraphText} = require('./idml');
const {headingLevel, roleOf} = require('./styles');

/** Что делает с абзацем сборка книги — по роли из styles.js */
const WHAT = {
	heading: 'заголовок',
	body: 'обычный абзац',
	indent: '[indent] — висячий отступ',
	list: 'список',
	orderedList: 'нумерованный список',
	insetList: 'список во врезке',
	insetOrderedList: 'нумерованный список во врезке',
	insetHeading: 'заголовок врезки',
	insetBody: 'текст врезки',
	readaloud: 'блок для чтения вслух',
	caption: 'подпись к картинке',
	credit: 'автор иллюстрации',
	chapterLabel: 'надпись над заголовком главы',
	properties: 'строка свойств',
	letter: 'письмо (идёт обычным абзацем)',
	creditsLine: 'строка выходных данных',
	footnote: 'сноска',
	tableTitle: 'название таблицы',
	noteHeading: 'заголовок примечания',
	noteBody: 'текст примечания',
	sbName: 'блок параметров: название',
	sbType: 'блок параметров: тип',
	sbMain: 'блок параметров: характеристики',
	sbEntry: 'блок параметров: свойство',
	sbSection: 'блок параметров: раздел',
	toc: 'оглавление — пропускается',
};

function main() {
	const book = ensureDirs(loadBook());
	const stories = readStories(book.idmlPath);

	const used = new Map();
	for (const story of stories.values()) {
		for (const paragraph of story.paragraphs) {
			if (!paragraphText(paragraph).trim() && !paragraph.objects.length) continue;
			used.set(paragraph.style, (used.get(paragraph.style) || 0) + 1);
		}
	}

	const rows = [...used].sort((a, b) => b[1] - a[1]);
	const width = Math.max(...rows.map(([style]) => style.length));
	const unknown = [];

	for (const [style, count] of rows) {
		const level = headingLevel(style);
		const role = roleOf(style);
		const what = level !== undefined ? `${WHAT.heading} ${level + 1} уровня` : WHAT[role] || role;
		if (role === 'body' && level === undefined) unknown.push(style);
		console.log(`${style.padEnd(width)}  ${String(count).padStart(5)}  ${what}`);
	}

	console.log(`\nстилей в тексте: ${rows.length}, абзацев: ${[...used.values()].reduce((a, b) => a + b, 0)}`);
	console.log(`без своего правила (идут обычным текстом): ${unknown.length}`);
	if (unknown.length) console.log(unknown.map((style) => `  ${style}`).join('\n'));
}

if (require.main === module) {
	main();
}

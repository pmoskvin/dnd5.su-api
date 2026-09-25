const HEADING_LEVELS = {
	'Chapter Heading': 0,
	'Heading 1 wide': 0,
	'Heading 1 in text': 1,
	'Heading 1 in text огл': 1,
	'Heading 1 in text огл lvl 1': 1,
	'Heading 1 on class': 1,
	'Heading 2': 2,
	'Heading 2 огл': 2,
	'Heading 2 New column': 2,
	'Heading 2 with short border': 2,
	'Secondary Heading 1': 2,
	'Heading 3': 3,
	'Heading 3 new column': 3,
	'Heading 3 Огл 3 lvl': 3,
	'Heading 4': 4,
	'Heading 5': 4,
	'Heading 5 Огл': 4,
};

const ROLES = {
	'Разнесенный текст': 'chapterLabel',
	'Подпись в картинкам': 'caption',
	'Автор иллюстрации': 'credit',
	'Normal Indent Inside': 'indent',
	'Normal List': 'list',
	'Normal Spell List': 'list',
	List: 'list',
	'Normal Order List ': 'orderedList',
	'Inset List': 'insetList',
	'Inset order List': 'insetOrderedList',
	'Inset List without markers': 'insetList',
	'Inset Heading': 'insetHeading',
	'Inset Heading Огл': 'insetHeading',
	'Inset Bold': 'insetBody',
	'Inset Description': 'insetBody',
	'Inset Indent': 'insetBody',
	'Inset No Indent': 'insetBody',
	'Inset Indent Read': 'readaloud',
	'Inset No Indent Read': 'readaloud',
	'Normal properties': 'properties',
	'Normal Letter': 'letter',
	'Учасники проекта': 'creditsLine',
	Сноска: 'footnote',
	'Таблица:Таблица-Название таблици': 'tableTitle',
	'Примечание:Примечание-Заголовок': 'noteHeading',
	'Примечание:Примечание-первый абзац': 'noteBody',
	'Примечание:Примечание-текст': 'noteBody',
	'statblock:Statblock - label': 'sbName',
	'statblock:Statblock - type': 'sbType',
	'statblock:Statblock - main': 'sbMain',
	'statblock:Statblock - descriptions': 'sbEntry',
	'statblock:Statblock - descriptions indent': 'sbEntry',
	'statblock:Statblock - indent': 'sbEntry',
	'statblock:Statblock - spells': 'sbEntry',
	'statblock:Stsablock - actions': 'sbSection',
	'$ID/TOC title': 'toc',
	'Подзаголовок оглавления': 'toc',
	'Подзаголовок оглавления 1lvl': 'toc',
	'Подзаголовок оглавления 3lvl': 'toc',
};

const READALOUD_STYLES = new Set(['Inset Indent Read', 'Inset No Indent Read']);
const INSET_STYLES = new Set([
	'Inset Bold',
	'Inset Description',
	'Inset Heading',
	'Inset Heading Огл',
	'Inset Indent',
	'Inset No Indent',
	'Inset List',
	'Inset List without markers',
	'Inset order List',
]);

function headingLevel(style) {
	return HEADING_LEVELS[style];
}

function roleOf(style) {
	if (HEADING_LEVELS[style] !== undefined) return 'heading';
	return ROLES[style] || 'body';
}

module.exports = {headingLevel, roleOf, READALOUD_STYLES, INSET_STYLES, HEADING_LEVELS, ROLES};

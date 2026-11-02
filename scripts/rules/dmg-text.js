const {markupText, buildIndex} = require('../book/markup');
const {loadDictionary} = require('../book/markup-dictionary');
const {dropChapterReferences, onePerTarget} = require('./render-blocks');

/** одно и то же в разных кусках перевода называется по-разному: приводим к названиям сайта */
const NAMES = [
	['Горящие руки', 'Пылающие руки'],
	['Похоронный звон', 'Звон по мёртвым'],
	['Колода многих вещей', 'Колода чудес'],
	['Колоды многих вещей', 'Колоды чудес'],
	['Колоду многих вещей', 'Колоду чудес'],
	['Колодой многих вещей', 'Колодой чудес'],
	['Мифриловый доспех', 'Мифральная броня'],
	['Адамантиновый доспех', 'Адамантиновая броня'],
	['Ллос', 'Лолт'],
	['Лолс', 'Лолт'],
	['Тариздун', 'Тариздан'],
	['Иоланд', 'Йоланд'],
	['Королева Воздуха и Тьмы', 'Королева Ветра и Тьмы'],
	['Королевы Воздуха и Тьмы', 'Королевы Ветра и Тьмы'],
];

/**
 * Названия планов по глоссарию (Индекс терминов): Внеземелье, Лимб, Гадес, Звериные Земли, Целестия, Арборея,
 * Позитивный и Негативный планы, Война Крови. Сначала фразы, где меняется согласование, потом падежные формы.
 */
const PLANE_NAMES = [
	['Внешние земли лежат', 'Внеземелье лежит'],
	['Внешние земли — огромный диск. Именно на них', 'Внеземелье — огромный диск. Именно на него'],
	['Внешние земли больше всего похожи', 'Внеземелье больше всего похоже'],
	['Внешние земли остаются', 'Внеземелье остаётся'],
	['называя Внешние земли', 'называя Внеземелье'],
	['всем Внешним землям', 'всему Внеземелью'],
	[/Внешних землях/g, 'Внеземелье'],
	[/Внешних земель/g, 'Внеземелья'],
	[/Внешним землям/g, 'Внеземелью'],
	[/Внешними землями/g, 'Внеземельем'],
	[/Внешние земли/g, 'Внеземелье'],
	['явиться в Лимбо', 'явиться в Лимб'],
	[/([Вв]) Лимбо(?![а-яё])/g, '$1 Лимбе'],
	[/([Уу]|хаос|из|для|до) Лимбо(?![а-яё])/g, '$1 Лимба'],
	[/Лимбо(?![а-яё])/g, 'Лимб'],
	[/Хадес/g, 'Гадес'],
	[/Земли Зверей/g, 'Звериные Земли'],
	[/Земель Зверей/g, 'Звериных Земель'],
	[/Землях Зверей/g, 'Звериных Землях'],
	[/Землям Зверей/g, 'Звериным Землям'],
	[/Гора Селестия/g, 'Целестия'],
	[/Горы Селестия/g, 'Целестии'],
	[/Горе Селестия/g, 'Целестии'],
	[/Гору Селестия/g, 'Целестию'],
	[/Селести/g, 'Целести'],
	[/Арбореа(?![а-яё])/g, 'Арборея'],
	[/Отрицательн([а-яё]+) план/g, 'Негативн$1 план'],
	[/Положительн([а-яё]+) план/g, 'Позитивн$1 план'],
	[/Кровавая война/g, 'Война Крови'],
	[/Кровавой войны/g, 'Войны Крови'],
	[/Кровавой войне/g, 'Войне Крови'],
	[/Кровавую войну/g, 'Войну Крови'],
	[/Кровавой войной/g, 'Войной Крови'],
];

/** единые названия: и для текста, и для заголовков статей */
function normalizeNames(text) {
	let out = String(text);
	for (const [from, to] of NAMES) out = out.split(from).join(to);
	for (const [from, to] of PLANE_NAMES) out = typeof from === 'string' ? out.split(from).join(to) : out.replace(from, to);
	return out;
}

/** «Бастион» в переводе DMG — на сайте «Оплот» (так и в описании Колоды чудес); «бастионный агат» — минерал, не трогаем */
const BASTION = [/([Бб])астион(?!н)/g, (whole, letter) => (letter === 'Б' ? 'Оплот' : 'оплот')];

/** отсылки к главам и разделам книги, которых на сайте нет */
const DMG_REFERENCES = [
	[/\s*\((?:см\. )?(?:раздел )?«[^»]+»(?: в главе \d+| ниже| выше| далее)?\)/g, ''],
	[/\s*(?:См\.|Подробнее см\.|Подробнее — в) (?:раздел[еу]? )?«[^»]+» (?:в главе \d+|в этой главе|ниже|выше|далее)\./g, ''],
	[/ в главе \d+(?= этой книги|[.,;)])/g, ''],
	[/,? (?:описанн\S+|приведённ\S+) в главе \d+/g, ''],
	[/ (?:из|в) (?:этой|данной) главе/g, ''],
	[/([Вв]) главе \d+ «Книги игрока»/g, '$1 «Книге игрока»'],
	[/([вВ]) приложении [БB]/g, '$1 статье «{@rule adventure-maps, Карты для приключений}»'],
	[/из приложения [БB]/g, 'из статьи «{@rule adventure-maps, Карты для приключений}»'],
	[/приложение [БB]/g, '«{@rule adventure-maps, Карты для приключений}»'],
];

const normTitle = (text) =>
	String(text || '')
		.toLowerCase()
		.replace(/ё/g, 'е')
		.trim();

/** словари для ссылок: заклинания и магические предметы — курсив, правила (с новыми статьями extra) и прочее — простой текст */
async function loadDictionaries(rows, extra = []) {
	const dictionary = (await loadDictionary()).filter((entry) => !['term', 'condition', 'action'].includes(entry.kind));
	const ruleTitles = [];
	for (const row of rows) for (const title of [row.title, ...String(row.alternativeTitles || '').split(',')].filter(Boolean)) ruleTitles.push({kind: 'term', id: row.id, title: title.trim()});
	for (const {id, titles} of extra) for (const title of titles) ruleTitles.push({kind: 'term', id, title});
	const dictionaries = {
		italic: buildIndex(dictionary.filter((entry) => entry.kind === 'spell' || entry.kind === 'magic-item')),
		plain: buildIndex([...ruleTitles, ...dictionary.filter((entry) => ['skill', 'size', 'creatureType', 'feat'].includes(entry.kind))], {plain: true}),
	};
	return {dictionaries};
}

/** чистка переведённого текста: единые названия, отсылки к главам → ссылки или ничего, разметка ссылками */
function makeClean({dictionaries, ruleIds, linkSection = (title) => `«${title}»`}) {
	return (text, id) => {
		let out = normalizeNames(text.replace(...BASTION));
		out = out.replace(/«([^«»\n]+)»(?:,? (?:в )?(?:этой )?глав[еаыу] \d+(?: «[^»]+»)?| (?:в )?приложени[ияе] [А-Г]| (?:ниже|выше|далее|дальше))/g, (whole, title) => linkSection(title, id));
		out = out.replace(/(раздел\S* )«([^«»{}\n]+)»/g, (whole, lead, title) => lead + linkSection(title, id));
		out = dropChapterReferences(out);
		for (const [pattern, replace] of DMG_REFERENCES) out = out.replace(pattern, replace);
		const leads = [];
		out = out.replace(/_\*[^*\n]+?\*_|(?<=^|\n)#+ [^\n]+|\[table[^\]]*\]/g, (lead) => `\u0000${leads.push(lead) - 1}\u0000`);
		out = markupText(out, dictionaries, null);
		out = out.replace(/\u0000(\d+)\u0000/g, (whole, index) => leads[Number(index)]);
		out = out.replace(/\{@(term|condition|action) ([\w-]+), ([^}]+)\}/g, (whole, kind, target, title) => (ruleIds.has(target) ? `{@rule ${target}, ${title}}` : title));
		return onePerTarget(out, id);
	};
}

module.exports = {NAMES, DMG_REFERENCES, normTitle, normalizeNames, loadDictionaries, makeClean};

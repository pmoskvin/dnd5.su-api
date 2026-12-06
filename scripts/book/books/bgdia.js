// Врата Балдура. Нисхождение в Авернус — источник текста: OCR страниц PDF (bgdia-ocr.json)
module.exports = {
	id: 'BGDIA',

	// приложение В — предметы, приложение Г — существа
	itemsChapter: 1,
	bestiary: 2,

	ocr: {
		file: 'bgdia-ocr.json',
		items: {from: 224, to: 228},
		creatures: {from: 229, to: 244},
	},

	chapters: [
		{order: 1, label: 'Приложение В', title: 'Магические предметы'},
		{order: 2, label: 'Приложение Г', title: 'Существа'},
	],

	// иллюстрации переизданных чудовищ на зеркале лежат под кодами исходных книг
	artSources: ['BGDIA', 'MTF', 'VGM'],

	// в приложении Г переизданы блоки из MTF/VGM: добираем их в бестиарий книги
	extraMonsters: [
		{name: 'Amnizu', source: 'MTF'},
		{name: 'Baphomet', source: 'MTF'},
		{name: 'White Abishai', source: 'MTF'},
		{name: 'Bulezau', source: 'MTF'},
		{name: 'Yeenoghu', source: 'MTF'},
		{name: 'Redcap', source: 'VGM'},
		{name: 'Merregon', source: 'MTF'},
		{name: 'Nupperibo', source: 'MTF'},
		{name: 'Narzugon', source: 'MTF'},
	],

	// русский заголовок (или его OCR-вариант) → id из бестиария; title — нормальное имя
	monsterIds: {
		АМНИЦУ: {id: 'amnizu', title: 'Амницу'},
		БАФОМЕТ: {id: 'baphomet', title: 'Бафомет'},
		'БЕЛЫЙ АБИШАЙ': {id: 'white-abishai', title: 'Белый абишай'},
		БУЛЕЗАУ: {id: 'bulezau', title: 'Булезау'},
		ЗАРИЭЛЬ: {id: 'archduke-zariel-of-avernus', title: 'Зариэль, эрцгерцогиня Авернуса'},
		'ЗАРИЭЛЬ, ЭРЦГЕРЦОГИНЯ АВЕРНУСА': {id: 'archduke-zariel-of-avernus', title: 'Зариэль, эрцгерцогиня Авернуса'},
		ЙЕНОГУ: {id: 'yeenoghu', title: 'Йеногу'},
		'КРАСНЫЙ КОЛПАК': {id: 'redcap', title: 'Красный колпак'},
		"КРОКЕК'ТОИК": {id: 'crokek-toeck', title: "Крокек'тоик"},
		'КУЛАК БЕЙНА': {id: 'fist-of-bane', title: 'Кулак Бейна'},
		'ЖЕЛЕЗНЫЙ КОНСУЛ': {id: 'iron-consul', title: 'Железный консул'},
		'ЧЁРНАЯ РУКАВИЦА БЕЙНА': {id: 'black-gauntlet-of-bane', title: 'Чёрная рукавица Бейна'},
		'ЖНЕЦ БААЛА': {id: 'reaper-of-bhaal', title: 'Жнец Баала'},
		'ГЛАВА СМЕРТИ БААЛА': {id: 'death-s-head-of-bhaal', title: 'Глава смерти Баала'},
		'НЕКРОМАЙТ МИРКУЛА': {id: 'necromite-of-myrkul', title: 'Некромайт Миркула'},
		'ЧЕРЕПОБ6ЕЦ МИРКУЛА': {id: 'skull-lasher-of-myrkul', title: 'Черепобоец Миркула'},
		'ЧЕРЕПОБОЕЦ МИРКУЛА': {id: 'skull-lasher-of-myrkul', title: 'Черепобоец Миркула'},
		'МАСТЕР ДУШ': {id: 'master-of-souls', title: 'Мастер душ'},
		'ночной клинок': {id: 'night-blade', title: 'Ночной клинок'},
		МЕРРЕГОН: {id: 'merregon', title: 'Меррегон'},
		'МЯСНОЙ ГОЛЕМ ИЗ БЕСТИЙ': {id: 'fiendish-flesh-golem', title: 'Мясной голем из бестий'},
		НАППЕРИБО: {id: 'nupperibo', title: 'Напперибо'},
		НАРЗУГОН: {id: 'narzugon', title: 'Нарзугон'},
		ОЛЛИФАНТ: {id: 'hollyphant', title: 'Оллифант'},
		'ОСА ПРЕИСПОДНЕЙ': {id: 'hellwasp', title: 'Оса преисподней'},
		ТРЕССИМ: {id: 'tressym', title: 'Трессим'},
	},

	// предметы приложения, переизданные из других книг на 5e.tools
	extraItemNames: ['Infernal Tack'],

	// русский заголовок раздела → id предмета
	itemIds: {
		'Боевой Штандарт Дьявольской Мощи': 'battle-standard-of-infernal-power',
		'Дьявольская Коробка С Секретом': 'infernal-puzzle-box',
		'Дьявольская Сбруя': 'infernal-tack',
		Маталоток: 'matalotok',
		'Меч Зариэли': 'sword-of-zariel',
		'Монета Души': 'soul-coin',
		'Обсидианово-кремневые Драконьи Латы': 'obsidian-flint-dragon-plate',
		'Оружие Пламени Преисподней': 'hellfire-weapon',
		'Рукавицы Пламенной Ярости': 'gauntlets-of-flaming-fury',
		Храмоед: 'fane-eater',
		'Шлем Владыки Дьяволов': 'helm-of-devil-command',
	},

	// вариант без записи в 5e.tools: «Оружие (любое), необычное»
	extraItemRecords: [
		{
			id: 'hellfire-weapon',
			originalTitle: 'Hellfire Weapon',
			type: 'W',
			rarity: 'U',
			wondrous: 0,
			reqAttune: 0,
			reqAttuneText: null,
			weight: null,
			page: 226,
			source: [{book: 'BGDIA', page: 226}],
			originalDescription: null,
			numbers: null,
		},
	],

	// заголовок щита OCR не распознал, текст попал внутрь раздела шлема —
	// заводим отдельной записью, вычищенное описание лежит в bgdia-text.js
	extraItems: [{id: 'shield-of-the-hidden-lord', title: 'Щит Скрытого Владыки', page: 227}],

	// групповые разделы и врезки — не существа
	nonMonsterHeadings: [
		'ПРИЛОЖЕНИЕ Г. СУЩЕСТВА',
		'КУЛЬТИСТЫ МЁРТВОЙ ТРОИЦЫ',
		'БЕЙН И ЕГО ПОСЛЕДОВАТЕЛИ',
		'БААЛ И ЕГО ПОСЛЕДОВАТЕЛИ',
		'Миркул И ЕГО ПОСЛЕДОВАТЕЛИ',
		'МИРКУЛ И ЕГО ПОСЛЕДОВАТЕЛИ',
		'ВАРИАНТ: призыв дьяволов',
		'ВАРИАНТ: БЕЗУМНЫЙ КОЛПАК',
	],

	// подписи иллюстраций, попадающие внутрь колонок блоков
	captions: ['Тебвиус Криг', 'Тавиус Криг', 'в виде амниц9', 'в виде амницу', 'Тебвиус Криг в виде амниц9'],
};

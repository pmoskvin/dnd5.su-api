// Вотердип. Драконий куш — вёрстки нет, источник текста: OCR страниц PDF (wdh-ocr.json)
module.exports = {
	id: 'WDH',

	// приложение А — предметы, приложение Б — существа
	itemsChapter: 1,
	bestiary: 2,

	// токены переизданий лежат в папках исходных книг 5e.tools (VGM)
	englishBooks: ['WDH', 'VGM'],

	// файлы иллюстраций на 5e.tools не повторяют название чудовища
	artNames: {
		'osvaldo-cassalanter': ['Osvaldo'],
		'orond-gralhund': ['The Gralhunds'],
		'yalah-gralhund': ['The Gralhunds'],
	},

	ocr: {
		file: 'wdh-ocr.json',
		items: {from: 190, to: 193},
		creatures: {from: 194, to: 221},
	},

	chapters: [
		{order: 1, label: 'Приложение А', title: 'Магические предметы'},
		{order: 2, label: 'Приложение Б', title: 'Чудовища и персонажи мастера'},
	],

	// напечатанные в книге переиздания базовых чудовищ, которых нет в bestiary-wdh.json
	extraMonsters: [
		{name: 'Bard', source: 'VGM'}, // «БАЦ» в OCR — искажённый «БАРД»
		{name: 'Volothamp Geddarm', base: 'Bard', source: 'VGM'},
		{name: 'Gazer', source: 'VGM'}, // Зритель, любимец Занатара
		{name: 'Swashbuckler', source: 'VGM'}, // Рубака
		{name: 'Martial Arts Adept', source: 'VGM'},
		{name: 'Apprentice Wizard', source: 'VGM'}, // Ученик волшебника
	],

	// заголовок в книге (строчными, после normName) → id записи 5e.tools
	monsterIds: {
		'АМАЛИЯ КАССАЛАНТЕР': 'ammalia-cassalanter',
		АМЕРГО: 'ahmaergo',
		БАЦ: {id: 'bard', title: 'Бард'}, // искажённый заголовок блока в OCR
		БАРД: 'bard',
		'БАРНИБУС БЛАствинд': 'barnibus-blastwind',
		'ВАДЖРА САФАР': 'vajra-safahr',
		'ВИКТОРО КАССАЛАНТЕР': 'victoro-cassalanter',
		'ВОЛОТАМП (Воло) ГЕДДАРМ': 'volothamp-geddarm',
		'ВОЛОТАМП ГЕДДАРМ': 'volothamp-geddarm',
		'ВСАДНИК КАВАЛЕРИИ ГРИФОНОВ': 'griffon-cavalry-rider',
		ДАРНАН: 'durnan',
		'ДЖАЛЕСТР СИЛЬВЕРМЕЙН': 'jalester-silvermane',
		'ДЖАРЛАКСЛ Бэнр': 'jarlaxle-baenre',
		'ДРОУ-СТРЕЛОК': 'drow-gunslinger',
		ЗАНАТАР: 'xanathar',
		ЗРИТЕЛЬ: 'gazer',
		'ЗИРАЖ-ОХОТНИК': 'ziraj-the-hunter',
		'ИСТРИД Хорн': 'istrid-horn',
		'ЛЕЙРАЛЬ СИЛЬВЕРХЕНД': 'laeral-silverhand',
		МАНШУН: 'manshoon',
		'МАСТЕР БОЕВЫХ ИСКУССТВ': 'martial-arts-adept',
		'МЕЙЛУН ВАРДРАГОН': 'meloon-wardragon',
		МИРТ: 'mirt',
		НАЙХИЛЮР: 'nihiloor',
		"НАР'ЛЬ ЗЕБРИНДАС": {id: 'nar-l-xibrindas', title: "Нар'ль Зебриндас"},
		"НОСКА УР'ГРЕй": {id: 'noska-ur-gray', title: "Носка Ур'грей"},
		ОРАНАКС: 'aurinax',
		'ОРОНД ГРОЛХУНД': 'orond-gralhund',
		'ОСВАЛЬДО КАССАЛАНТЕР': 'osvaldo-cassalanter',
		ПРОВОРНИК: 'nimblewright',
		'ДАВИЛ СТАРСОНГ': 'davil-starsong',
		'РЕмолия ХЕВЕНТРИ': 'remallia-haventree',
		'РЕНЕйр НЕВЕРЕМБЕР': 'renaer-neverember',
		РУБАКА: 'swashbuckler',
		'СЕЙТ КРОМЛИ': 'saeth-cromley',
		'Скимо ВИРДБОТЛ': 'skeemo-weirdbottle',
		'СОЛУН ЗЕБРИНДАС': 'soluun-xibrindas',
		'ТАШЛИН ЯФИРА': 'tashlyn-yafeera',
		'ТОРВИН ТВИНБЕРД': 'thorvin-twinbeard',
		'УЧЕНИК ВОЛШЕБНИКА': 'apprentice-wizard',
		'Ученик ВОЛШЕБНИКА': 'apprentice-wizard',
		'ФЕЛЬРЕКТ ЛАФИН': 'fel-rekt-lafeen',
		"КРЕББИГ МАСК'ИЛЬ'ИР": 'krebbyg-masq-il-yr',
		'Флун БЛАГМАР': 'floon-blagmaar',
		ХАЛОМ: 'hlam',
		'ХОДЯЧАЯ СТАТУЯ ВОТЕРДИПА': 'walking-statue-of-waterdeep',
		'ХОДЯЧИЕ СТАТУИ ВОТЕРДИПА': 'walking-statue-of-waterdeep',
		ХРАББОЗ: 'hrabbaz',
		'ЧЁРНАЯ ГАДЮКА': 'black-viper',
		'ЯЛА ГРОЛХУНД': 'yalah-gralhund',
	},

	// название раздела приложения А (после titleCase) → id предмета 5e.tools:
	// числа в OCR надёжности нет, автоматика их сопоставляет неправильно
	itemIds: {
		'Бумажная Птица': 'paper-bird',
		'Глазная Повязка Валета': 'knave-s-eye-patch',
		'Драконий Посох Агерона': 'dragonstaff-of-ahghairon',
		'Дым-порох': 'smokepowder',
		'Значок Стражи': 'badge-of-the-watch',
		'Камень Голорра': 'stone-of-golorr',
		'Кольцо Распознания Истины': 'ring-of-truth-telling',
		'Лазурное Лезвие': 'azuredge',
		'Набор Лорда': 'lord-s-ensemble',
		'Наруч Летающих Кинжалов': 'bracer-of-flying-daggers',
		'Перо Призыва Диатримы': 'feather-of-diatryma-summoning',
		'Чёрный Посох': 'blackstaff',
	},

	// записи без собственного блока, чьи свойства книга отсылает к напечатанному:
	// «Параметры. Солун Зебриндас — … дроу-стрелок со следующими особенностями»
	traitBases: {
		'soluun-xibrindas': 'drow-gunslinger',
	},

	// русские заголовки, которые не являются существами (групповые разделы, врезки)
	nonMonsterHeadings: [
		'ГОРОДСКАЯ ГВАРДИЯ',
		'ГородсКАЯ ГВАРДИЯ',
		'ЗВАНИЯ ГОРОДСКОЙ ГВАРДИИ',
		'ГОРОДСКАЯ СТРАЖА',
		'ЗВАНИЯ ГОРОДСКОЙ СТРАЖИ',
		'РАЗБОЙНИКИ РОКА',
	],
};

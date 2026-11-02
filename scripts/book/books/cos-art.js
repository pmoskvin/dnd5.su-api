/**
 * Иллюстрации книги: в приложении Г соседство с блоком ничего не значит, поэтому привязка ручная.
 * Ключ — id сущности, значения — имена опубликованных файлов без расширения. Портреты, которых
 * нет в вёрстке, взяты из fluff 5e.tools (`files`).
 */
const file = (name, width, height) => ({path: `books/cos/${name}.webp`, title: null, credit: null, width, height});

module.exports = {
	monsters: {
		'baba-lysaga': ['baba-lysaga'],
		'barovian-witch': ['barovian-witch'],
		wereraven: ['155-637515969684846750'],
		'tree-blight-cos': ['tree-blight'],
		'strahd-s-animated-armor': ['636623960253938131'],
		'guardian-portrait': ['guardian-portrait'],
		'baba-lysaga-s-creeping-hut': ['baba-lysaga-s-creeping-hut'],
		'izek-strazni': ['636623996907006468'],
		'madam-eva': ['key-art'],
		'pidlwick-ii': ['636623996229835683'],
		rahadin: ['636623996027511661'],
		rictavio: ['636623995708971736'],
		'strahd-von-zarovich': ['153-636988936829621698', 'key-art'],
		mongrelfolk: ['mongrelfolk'],
		'phantom-warrior': ['636623996440271782'],
		'ezmerelda-d-avenir': ['636623997177812461'],
	},
	items: {
		'saint-markovia-s-thighbone': ['saint-markovia-s-thighbone'],
		'icon-of-ravenloft': ['icon-of-ravenloft'],
		'blood-spear': ['blood-spear'],
		'gulthias-staff': ['gulthias-staff'],
		'holy-symbol-of-ravenkind': ['holy-symbol-of-ravenkind'],
		sunsword: ['sunsword'],
	},
	files: {
		'tree-blight': file('tree-blight', 1000, 723),
		'guardian-portrait': file('guardian-portrait', 598, 800),
		'baba-lysaga-s-creeping-hut': file('baba-lysaga-s-creeping-hut', 1000, 592),
		mongrelfolk: file('mongrelfolk', 781, 1000),
		'153-636988936829621698': file('153-636988936829621698', 300, 364),
		'155-637515969684846750': file('155-637515969684846750', 500, 500),
	},
};

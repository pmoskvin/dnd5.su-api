/**
 * Художники en → ru: общий словарь картинок сайта («картинки/_work/художники.js», из листа «Авторы» глоссария)
 * и имена из DMG 2024, которых там нет (их стоит внести в лист «Авторы»).
 */
const BASE = require('D:/OneDrive/Папка 1 прогон/картинки/_work/художники.js');

const DMG2024 = {
	'Aleksi Briclot': 'Алекси Бриклот',
	'Alfven Ato': 'Альвен Ато',
	'Caio E Santos': 'Кайо Э. Сантос',
	'Chase Stone': 'Чейз Стоун',
	'Chris Seaman': 'Крис Симэн',
	CoupleOfKooks: 'CoupleOfKooks',
	'Cullen Cole': 'Каллен Коул',
	'Dawn Carlos': 'Доун Карлос',
	'Diana Cearley': 'Диана Сирли',
	'Dyson Logos': 'Дайсон Логос',
	'Filip Burburan': 'Филип Бурбуран',
	'Francesca Baerald': 'Франческа Баэральд',
	'Helder Almeida': 'Элдер Алмейда',
	'Jason Juta': 'Джейсон Юта',
	'Joy Ang': 'Джой Энг',
	'Julian Kok': 'Джулиан Кок',
	'Justyna Gil': 'Юстына Гиль',
	'Livia Prima': 'Ливия Прима',
	'Mike Schley': 'Майк Шли',
	'Olena Richards': 'Олена Ричардс',
	'Olly Lawson': 'Олли Лоусон',
	'Richard Whitters': 'Ричард Уиттерс',
	'Robin Olausson': 'Робин Олауссон',
	'Sam Keiser': 'Сэм Кайзер',
	'Scott Murphy': 'Скотт Мёрфи',
	'Tyler Jacobson': 'Тайлер Джейкобсон',
	"William O'Connor": 'Уильям О’Коннор',
};

const ALL = {...BASE, ...DMG2024};
const lower = new Map(Object.entries(ALL).map(([en, ru]) => [en.toLowerCase(), ru]));

/** имя художника по-русски; неизвестное — как есть */
function artist(name) {
	if (!name) return name;
	return ALL[name] || lower.get(String(name).toLowerCase()) || name;
}

module.exports = {artist};

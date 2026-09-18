const LETTERS = {
	а: 'a',
	б: 'b',
	в: 'v',
	г: 'g',
	д: 'd',
	е: 'e',
	ё: 'e',
	ж: 'zh',
	з: 'z',
	и: 'i',
	й: 'y',
	к: 'k',
	л: 'l',
	м: 'm',
	н: 'n',
	о: 'o',
	п: 'p',
	р: 'r',
	с: 's',
	т: 't',
	у: 'u',
	ф: 'f',
	х: 'h',
	ц: 'c',
	ч: 'ch',
	ш: 'sh',
	щ: 'sch',
	ъ: '',
	ы: 'y',
	ь: '',
	э: 'e',
	ю: 'yu',
	я: 'ya',
};

const ALLOWED = new RegExp('[a-z0-9]');

/** Адрес раздела книги не должен меняться при правке заголовка, поэтому id — транслит названия */
function toSlug(text, limit = 60) {
	const letters = [];
	for (const char of String(text).toLowerCase()) {
		const letter = LETTERS[char];
		if (letter !== undefined) letters.push(letter);
		else if (ALLOWED.test(char)) letters.push(char);
		else letters.push(' ');
	}
	return letters
		.join('')
		.trim()
		.split(new RegExp('[ ]+'))
		.join('-')
		.slice(0, limit)
		.replace(new RegExp('-+' + String.fromCharCode(36)), '');
}

/** В одной главе одинаковые заголовки встречаются, поэтому повторам добавляется номер */
function createSlugs() {
	const used = new Map();
	return (text, fallback = 'razdel') => {
		const base = toSlug(text) || fallback;
		const count = (used.get(base) || 0) + 1;
		used.set(base, count);
		return count > 1 ? `${base}-${count}` : base;
	};
}

module.exports = {toSlug, createSlugs};

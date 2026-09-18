const LETTERS: Record<string, string> = {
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

const ALLOWED = /[a-z0-9]/;

/** Адрес блока книги — транслит его названия: он не меняется при правке заголовка */
export function toSlug(text: string, limit = 60): string {
	const letters: string[] = [];
	for (const char of String(text).toLowerCase()) {
		const letter = LETTERS[char];
		if (letter !== undefined) letters.push(letter);
		else if (ALLOWED.test(char)) letters.push(char);
		else letters.push(' ');
	}
	return letters.join('').trim().split(/ +/).join('-').slice(0, limit).replace(/-+$/, '');
}

/** новый блок получает свободный адрес: к занятому дописывается номер */
export function uniqueSlug(text: string, taken: Set<string>, fallback = 'blok'): string {
	const base = toSlug(text) || fallback;
	if (!taken.has(base)) return base;
	let number = 2;
	while (taken.has(`${base}-${number}`)) number += 1;
	return `${base}-${number}`;
}

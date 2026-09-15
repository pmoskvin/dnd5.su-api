const LATIN = "qwertyuiop[]asdfghjkl;'zxcvbnm,.`QWERTYUIOP{}ASDFGHJKL:\"ZXCVBNM<>~";
const CYRILLIC = 'йцукенгшщзхъфывапролджэячсмитьбюёЙЦУКЕНГШЩЗХЪФЫВАПРОЛДЖЭЯЧСМИТЬБЮЁ';

const toCyrillic = new Map([...LATIN].map((char, index) => [char, CYRILLIC[index]]));
const toLatin = new Map([...CYRILLIC].map((char, index) => [char, LATIN[index]]));

/**
 * Тот же набор клавиш в другой раскладке: «jutyysq» → «огненный», «ашку» → «fire».
 * null — если в запросе смешаны алфавиты или букв нет: такой запрос раскладкой не объяснить.
 */
export function switchLayout(text: string): string | null {
	const latin = /[a-z]/i.test(text);
	const cyrillic = /[а-яё]/i.test(text);
	if (latin === cyrillic) return null;
	const map = latin ? toCyrillic : toLatin;
	return [...text].map((char) => map.get(char) ?? char).join('');
}

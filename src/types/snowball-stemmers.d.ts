declare module 'snowball-stemmers' {
	interface Stemmer {
		stem(word: string): string;
	}

	/** language — имя алгоритма Snowball: 'russian', 'english'… */
	export function newStemmer(language: string): Stemmer;
	export function algorithms(): string[];
}

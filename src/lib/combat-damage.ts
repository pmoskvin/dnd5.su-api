import {DAMAGE_TYPES} from '../search/pages-catalog';

export type DamagePart = {amount: number; type?: string};

/** защиты цели: виды урона; оговорки вроде «от немагических атак» бой сам не применяет — их решает мастер */
export type Defenses = {
	resistances: string[];
	immunities: string[];
	vulnerabilities: string[];
	/** защиты с оговоркой: только в журнал мастеру */
	conditional: string[];
};

export const NO_DEFENSES: Defenses = {resistances: [], immunities: [], vulnerabilities: [], conditional: []};

type MonsterDefense = {type?: string; note?: string; special?: string};

const typeLabel = (type?: string) => (type ? (DAMAGE_TYPES[type] || type).toLowerCase() : 'без вида');

/** защиты чудовища из блока параметров: безусловные — виды урона, с оговоркой — текстом */
export function monsterDefenses(monster: {resist?: unknown; immune?: unknown; vulnerable?: unknown}): Defenses {
	const parse = (value: unknown) => (Array.isArray(value) ? (value as MonsterDefense[]) : []);
	const plain = (entries: MonsterDefense[]) =>
		entries.filter((entry) => entry.type && !entry.note && !entry.special).map((entry) => entry.type!);
	const notes = (entries: MonsterDefense[], title: string) =>
		entries
			.filter((entry) => entry.note || entry.special)
			.map((entry) => `${title}: ${entry.special || `${typeLabel(entry.type)} ${entry.note}`}`);
	const resist = parse(monster.resist);
	const immune = parse(monster.immune);
	const vulnerable = parse(monster.vulnerable);
	return {
		resistances: plain(resist),
		immunities: plain(immune),
		vulnerabilities: plain(vulnerable),
		conditional: [
			...notes(resist, 'устойчивость'),
			...notes(immune, 'невосприимчивость'),
			...notes(vulnerable, 'уязвимость'),
		],
	};
}

export type AppliedDamage = {
	parts: (DamagePart & {original: number; note?: string})[];
	total: number;
};

/** невосприимчивость, затем устойчивость (вдвое меньше, с округлением вниз), затем уязвимость (вдвое больше) */
export function applyDefenses(parts: DamagePart[], defenses: Defenses): AppliedDamage {
	const applied = parts.map((part) => {
		const original = Math.max(0, Math.round(part.amount));
		const type = part.type;
		if (type && defenses.immunities.includes(type))
			return {...part, original, amount: 0, note: 'невосприимчивость'};
		let amount = original;
		const notes: string[] = [];
		if (type && defenses.resistances.includes(type)) {
			amount = Math.floor(amount / 2);
			notes.push('устойчивость');
		}
		if (type && defenses.vulnerabilities.includes(type)) {
			amount *= 2;
			notes.push('уязвимость');
		}
		return {...part, original, amount, note: notes.join(', ') || undefined};
	});
	return {parts: applied, total: applied.reduce((sum, part) => sum + part.amount, 0)};
}

/** «12 (колющий 8, огонь 4 → 0, невосприимчивость)» для журнала мастера */
/** вид урона в обороте с числом: «урона Огнём», «Режущего урона» — как на сайте */
const DAMAGE_PHRASES: Record<string, string> = {
	acid: 'урона Кислотой',
	bludgeoning: 'Дробящего урона',
	cold: 'урона Холодом',
	fire: 'урона Огнём',
	force: 'урона Силой',
	lightning: 'урона Молнией',
	necrotic: 'Некротического урона',
	piercing: 'Колющего урона',
	poison: 'урона Ядом',
	psychic: 'Психического урона',
	radiant: 'Лучистого урона',
	slashing: 'Режущего урона',
	thunder: 'урона Громом',
};
const damagePhrase = (type?: string) => (type && DAMAGE_PHRASES[type]) || 'урона';

/** «10 урона Огнём», «13: 10 Режущего урона, 3 урона Холодом»; защиты — стрелкой: «8 урона Огнём → 4, устойчивость» */
export function describeDamage(applied: AppliedDamage): string {
	const parts = applied.parts.map(
		(part) =>
			`${part.original} ${damagePhrase(part.type)}${
				part.amount !== part.original || part.note
					? ` → ${part.amount}${part.note ? `, ${part.note}` : ''}`
					: ''
			}`,
	);
	return parts.length === 1 ? parts[0] : `${applied.total}: ${parts.join(', ')}`;
}

/** СЛ испытания Концентрации от урона: половина урона, не меньше 10 и не больше 30 */
export const concentrationDc = (damage: number) => Math.min(30, Math.max(10, Math.floor(damage / 2)));

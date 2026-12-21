import {randomInt} from 'crypto';

export const ABILITIES = ['Strength', 'Dexterity', 'Constitution', 'Intelligence', 'Wisdom', 'Charisma'] as const;
export type AbilityName = (typeof ABILITIES)[number];

const SHORT: Record<AbilityName, string> = {
	Strength: 'Str',
	Dexterity: 'Dex',
	Constitution: 'Con',
	Intelligence: 'Int',
	Wisdom: 'Wis',
	Charisma: 'Cha',
};

const SCORE: Record<AbilityName, 'str' | 'dex' | 'con' | 'int' | 'wis' | 'cha'> = {
	Strength: 'str',
	Dexterity: 'dex',
	Constitution: 'con',
	Intelligence: 'int',
	Wisdom: 'wis',
	Charisma: 'cha',
};

/** модификатор характеристики существа по значению из блока параметров */
export const monsterAbilityModifier = (monster: Record<string, any>, ability: AbilityName) =>
	Math.floor(((monster[SCORE[ability]] ?? 10) - 10) / 2);

export const ABILITY_GENITIVE: Record<AbilityName, string> = {
	Strength: 'Силы',
	Dexterity: 'Ловкости',
	Constitution: 'Выносливости',
	Intelligence: 'Интеллекта',
	Wisdom: 'Мудрости',
	Charisma: 'Харизмы',
};

export const isAbility = (value: string): value is AbilityName => (ABILITIES as readonly string[]).includes(value);

/** бонусы испытаний чудовища: из блока параметров, без него — модификатор характеристики */
export function monsterSaveBonuses(monster: Record<string, any>): Record<AbilityName, number> {
	const saves = (monster.saves || {}) as Record<string, string>;
	return Object.fromEntries(
		ABILITIES.map((ability) => {
			const listed = saves[SHORT[ability]];
			const bonus =
				listed != null
					? parseInt(String(listed).replace('−', '-'), 10) || 0
					: Math.floor(((monster[SCORE[ability]] ?? 10) - 10) / 2);
			return [ability, bonus];
		}),
	) as Record<AbilityName, number>;
}

/** бонус испытания существа мастера с Утомлением: −2 за каждую степень */
export const saveBonusOf = (
	combatant: {saveBonuses?: Partial<Record<AbilityName, number>>; exhaustion?: number},
	ability: AbilityName,
) => (combatant.saveBonuses?.[ability] ?? 0) - 2 * (combatant.exhaustion || 0);

/** «Legendary Resistance (3/Day…)» — сколько раз в день */
export function legendaryResistanceUses(traits: {originalTitle?: string | null}[]): number | undefined {
	for (const trait of traits) {
		const match = trait.originalTitle?.match(/^Legendary Resistance \((\d+)\/Day/i);
		if (match) return Number(match[1]);
	}
	return undefined;
}

const AUTO_FAIL_PHYSICAL = ['paralyzed', 'petrified', 'stunned', 'unconscious'];

/** испытания Силы и Ловкости проваливаются сами у Парализованного, Окаменевшего, Ошеломлённого и бессознательного */
export const autoFailsSave = (ability: AbilityName, conditions: string[]) =>
	(ability === 'Strength' || ability === 'Dexterity') &&
	conditions.some((condition) => AUTO_FAIL_PHYSICAL.includes(condition.toLowerCase()));

/** помеха к испытаниям Ловкости у Опутанного */
export const hasSaveDisadvantage = (ability: AbilityName, conditions: string[]) =>
	ability === 'Dexterity' && conditions.some((condition) => condition.toLowerCase() === 'restrained');

/** против чего у существа преимущество к испытаниям: из разметки особенностей (props.rollMode без условия) */
export function monsterSaveAdvantages(traits: {props?: unknown}[]): string[] {
	const against = traits.flatMap((trait) => {
		const modes = (trait.props as {rollMode?: {kind?: string; mode?: string; against?: string; if?: unknown}[]})
			?.rollMode;
		return (Array.isArray(modes) ? modes : [])
			.filter((mode) => mode.kind === 'save' && mode.mode === 'advantage' && mode.against && !mode.if)
			.map((mode) => String(mode.against));
	});
	return [...new Set(against)];
}

export function rollSave(bonus: number, disadvantage: boolean, advantage = false) {
	const first = randomInt(1, 21);
	const isPlain = disadvantage === advantage;
	const natural = isPlain
		? first
		: disadvantage
			? Math.min(first, randomInt(1, 21))
			: Math.max(first, randomInt(1, 21));
	return {natural, total: natural + bonus};
}

/**
 * какая доля урона проходит: half — при успехе половина (Огненный шар), иначе при успехе ничего; full — урон при любом
 * исходе, испытание только от состояний (Раскалённый металл); Изворотливость в испытании Ловкости на половину урона: при
 * провале половина, при успехе ничего
 */
export function saveDamageShare(
	success: boolean,
	halfOnSuccess: boolean,
	evasion: boolean,
	fullOnSuccess?: boolean,
): number {
	if (fullOnSuccess) return 1;
	if (evasion && halfOnSuccess) return success ? 0 : 0.5;
	if (success) return halfOnSuccess ? 0.5 : 0;
	return 1;
}

import {randomInt} from 'crypto';

/** «19d12 + 133» — бросок; не формула — undefined */
export function rollFormula(formula: string): number | undefined {
	const match = formula
		.replace(/\s+/g, '')
		.replace(/[−–]/g, '-')
		.match(/^(\d+)d(\d+)([+-]\d+)?$/);
	if (!match) return undefined;
	let total = Number(match[3] || 0);
	for (let i = 0; i < Number(match[1]); i++) total += randomInt(1, Number(match[2]) + 1);
	return Math.max(1, total);
}

/** бонус мастерства по Показателю опасности */
export function proficiencyByCr(cr?: string | null) {
	const [numerator, denominator] = String(cr || '0')
		.split('/')
		.map(Number);
	const value = denominator ? numerator / denominator : numerator || 0;
	return value < 5 ? 2 : Math.min(9, 3 + Math.floor((value - 5) / 4));
}

export const abilityModifier = (score?: number | null) => Math.floor(((score ?? 10) - 10) / 2);

/** ПЗ из блока параметров «27 (5d8 + 5)»: среднее или бросок по формуле */
export function monsterHitPoints(hp: unknown, roll: boolean): number {
	const average = parseInt(String(hp), 10) || 1;
	const formula = String(hp).match(/\(([^)]+)\)/)?.[1];
	return roll && formula ? (rollFormula(formula) ?? average) : average;
}

export const monsterInitiativeBonus = (monster: {
	dex?: number | null;
	initiativeProfBonus?: number | null;
	cr?: string | null;
}) => abilityModifier(monster.dex) + (monster.initiativeProfBonus || 0) * proficiencyByCr(monster.cr);

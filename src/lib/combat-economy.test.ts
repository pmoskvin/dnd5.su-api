import {describe, expect, it, vi} from 'vitest';

vi.mock('type-graphql', () => {
	const decorator = () => () => undefined;
	return {Field: decorator, InputType: decorator, Int: Number};
});
vi.mock('../entity/campaign/Encounter', () => ({CombatEconomy: class {}, freshEconomy: () => ({...FRESH})}));
vi.mock('../entity/character/CharacterSheet', () => ({CharacterSheet: {}}));
vi.mock('./encounter-access', () => ({findCombatant: vi.fn()}));
vi.mock('./encounter-engine', () => ({startLegendary: vi.fn()}));
vi.mock('./combat-receipts', () => ({queueSheetOps: vi.fn()}));
vi.mock('./sheet-ops', () => ({checkSheetOps: vi.fn()}));
vi.mock('../Any', () => ({Any: {}}));

import type {CombatEconomy, Encounter, EncounterCombatant} from '../entity/campaign/Encounter';
import {addedSpend, applyEconomy} from './combat-economy';

const FRESH: CombatEconomy = {
	actionsUsed: 0,
	extraActions: 0,
	bonusUsed: false,
	reactionUsed: false,
	attacksLeft: 0,
	slotSpellCast: false,
};
const economy = (patch: Partial<CombatEconomy> = {}): CombatEconomy => ({...FRESH, ...patch});
const encounter = (active: string[]) => ({active, reopened: [] as string[]}) as Encounter;
const combatant = (patch: Partial<CombatEconomy> = {}) =>
	({key: 'self', economy: economy(patch)}) as EncounterCombatant;

describe('смена оружия в тратах хода', () => {
	it('записывает смены совершённых атак и одной следующей', () => {
		const self = combatant();
		applyEconomy(
			encounter(['self']),
			self,
			economy({attacksMade: 1, weaponChangeAttacks: [1, 2], objectInteractionUsed: true}),
			false,
		);
		expect(self.economy).toMatchObject({
			attacksMade: 1,
			weaponChangeAttacks: [1, 2],
			objectInteractionUsed: true,
		});
	});

	it('не принимает смену под атаку, которой ещё не может быть', () => {
		expect(() =>
			applyEconomy(encounter(['self']), combatant(), economy({weaponChangeAttacks: [2]}), false),
		).toThrow('один раз за атаку');
	});

	it('не в свой ход оружие не сменить', () => {
		const spend = (patch: Partial<CombatEconomy>) => () =>
			applyEconomy(encounter([]), combatant(), economy(patch), false);
		expect(spend({weaponChangeAttacks: [1]})).toThrow('Сейчас не ваш ход');
		expect(spend({objectInteractionUsed: true})).toThrow('Сейчас не ваш ход');
	});

	it('запоздавший снимок не возвращает потраченные смены', () => {
		const newer = economy({attacksMade: 2, weaponChangeAttacks: [1, 2], objectInteractionUsed: true});
		expect(addedSpend(newer, economy({attacksMade: 1, weaponChangeAttacks: [1]}))).toMatchObject({
			attacksMade: 2,
			weaponChangeAttacks: [1, 2],
			objectInteractionUsed: true,
		});
	});
});

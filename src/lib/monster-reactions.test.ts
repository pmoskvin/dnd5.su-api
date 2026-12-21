import {describe, expect, it, vi} from 'vitest';

vi.mock('../entity/campaign/Encounter', () => ({freshEconomy: () => ({})}));
vi.mock('../entity/monster/MonsterTrait', () => ({MonsterTrait: {}}));

import {damageReactionCause, damageReactionsOf, MonsterReactionOption} from './monster-reactions';

const option = (on: MonsterReactionOption['on'], damageTypes?: string[]): MonsterReactionOption => ({
	key: on,
	title: on,
	on,
	traitId: on,
	damageTypes,
});

describe('damageReactionCause', () => {
	it('damaged без поводов атаки означает любой урон', () => {
		expect(damageReactionCause('damaged')).toBe('anyDamage');
		expect(damageReactionCause(['damaged'])).toBe('anyDamage');
	});

	it('атака в поводах оставляет реакцию только против урона атаки', () => {
		expect(damageReactionCause(['hit', 'damaged'])).toBe('attackDamage');
		expect(damageReactionCause(['attacked', 'damaged'])).toBe('attackDamage');
		expect(damageReactionCause(['allyAttacked', 'damaged'])).toBe('attackDamage');
	});
});

describe('damageReactionsOf', () => {
	const parts = [{amount: 5, type: 'fire'}];

	it('при уроне атаки подходят оба повода', () => {
		const reactions = [option('attackDamage'), option('anyDamage')];
		expect(damageReactionsOf(reactions, parts, true).map((one) => one.on)).toEqual(['attackDamage', 'anyDamage']);
	});

	it('при уроне не от атаки подходит только любой урон', () => {
		const reactions = [option('attackDamage'), option('anyDamage')];
		expect(damageReactionsOf(reactions, parts, false).map((one) => one.on)).toEqual(['anyDamage']);
	});

	it('виды урона фильтруются как раньше', () => {
		const reactions = [option('anyDamage', ['cold']), option('anyDamage', ['fire'])];
		expect(damageReactionsOf(reactions, parts, false).map((one) => one.damageTypes)).toEqual([['fire']]);
	});
});

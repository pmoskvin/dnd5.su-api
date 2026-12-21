import {describe, expect, it, vi} from 'vitest';

vi.mock('../entity/campaign/Encounter', () => ({freshEconomy: () => ({})}));
vi.mock('../entity/monster/MonsterTrait', () => ({MonsterTrait: {}}));
vi.mock('./combat-zones', () => ({fireZones: vi.fn()}));

import {respondersFor} from './combat-reactions';

const combatant = (key: string): any => ({
	key,
	kind: 'character',
	sheetId: key,
	team: 1,
	groupKey: key,
	name: key,
	hidden: false,
	surprised: false,
	initiative: null,
	initiativeBonus: 0,
	hp: 1,
	ac: 10,
	bloodied: false,
	conditions: [],
	deathSaves: false,
	turnEnded: false,
	defeated: false,
});

const responder = (key: string, damageOn?: 'attackDamage' | 'anyDamage') => ({
	stage: 'damage' as const,
	ally: true,
	key,
	title: key,
	damageOn,
});

const fixture = () => {
	const target = combatant('target');
	const ally = combatant('ally');
	const encounter: any = {combatants: [target, ally], order: [target.key, ally.key]};
	const snapshotOf = async (candidate: any) =>
		candidate.key === ally.key ? ({responders: [responder('attack'), responder('any', 'anyDamage')]} as any) : null;
	return {encounter, target, snapshotOf};
};

describe('respondersFor при уроне', () => {
	it('при уроне атаки оставляет ответы на атаку и на любой урон', async () => {
		const {encounter, target, snapshotOf} = fixture();
		const responders = await respondersFor(encounter, 'damage', target, snapshotOf, true);
		expect(responders[0].options.map((option) => option.key)).toEqual(['attack', 'any']);
	});

	it('при уроне не от атаки оставляет только ответы на любой урон', async () => {
		const {encounter, target, snapshotOf} = fixture();
		const responders = await respondersFor(encounter, 'damage', target, snapshotOf, false);
		expect(responders[0].options.map((option) => option.key)).toEqual(['any']);
	});
});

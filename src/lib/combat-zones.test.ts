import {describe, expect, it} from 'vitest';
import type {Encounter} from '../entity/campaign/Encounter';
import {claimZoneHit, cleanZone, fireZones, resetZoneHits} from './combat-zones';

const sceneWith = (oncePerTurn?: 'any' | 'enter') => {
	const zone = cleanZone({title: 'Терновая стена', triggers: ['enter', 'turnEnd'], insideKeys: ['rex'], oncePerTurn});
	const encounter = {zones: [zone], zoneFired: []} as unknown as Encounter;
	return {zone, encounter};
};

describe('зона один раз за ход', () => {
	it('any: после входа конец того же хода не срабатывает, следующего — срабатывает', () => {
		const {zone, encounter} = sceneWith('any');
		expect(claimZoneHit(zone, 'rex', 'enter')).toBe(true);
		expect(claimZoneHit(zone, 'rex', 'enter')).toBe(false);
		fireZones(encounter, 'rex', 'End');
		expect(encounter.zoneFired).toHaveLength(0);
		resetZoneHits(encounter);
		fireZones(encounter, 'rex', 'End');
		expect(encounter.zoneFired).toHaveLength(1);
	});

	it('any: другое существо в тот же ход страдает', () => {
		const {zone} = sceneWith('any');
		claimZoneHit(zone, 'rex', 'enter');
		expect(claimZoneHit(zone, 'wolf', 'enter')).toBe(true);
	});

	it('enter: повторный вход не считается, конец хода срабатывает', () => {
		const {zone, encounter} = sceneWith('enter');
		expect(claimZoneHit(zone, 'rex', 'enter')).toBe(true);
		expect(claimZoneHit(zone, 'rex', 'enter')).toBe(false);
		fireZones(encounter, 'rex', 'End');
		expect(encounter.zoneFired).toHaveLength(1);
	});

	it('без ограничения срабатывает каждый вход', () => {
		const {zone} = sceneWith();
		expect(claimZoneHit(zone, 'rex', 'enter')).toBe(true);
		expect(claimZoneHit(zone, 'rex', 'enter')).toBe(true);
	});
});

import {describe, expect, it} from 'vitest';
import type {RandomTableListItem} from './random-table-filter';
import {filterRandomTables} from './random-table-filter';

const table = (id: string, group: string, book?: string, theme?: string): RandomTableListItem => ({
	id,
	group,
	source: book ? [{book}] : [],
	params: theme ? {theme} : null,
});
const ids = (list: RandomTableListItem[]) => list.map((row) => row.id);

describe('filterRandomTables', () => {
	it('оставляет только перечисленные группы', () => {
		const tables = [table('world', 'world'), table('npc', 'npc'), table('dungeon', 'dungeon')];
		expect(ids(filterRandomTables(tables, 'inspiration', {groups: ['world', 'dungeon']}))).toEqual([
			'world',
			'dungeon',
		]);
	});

	it('убирает исключённые группы', () => {
		const tables = [table('hoard', 'hoard'), table('sub', 'magic-items-sub'), table('gem', 'gemstones')];
		expect(ids(filterRandomTables(tables, 'treasure', {excludeGroups: ['magic-items-sub']}))).toEqual([
			'hoard',
			'gem',
		]);
	});

	it('оставляет таблицы с id по одному из префиксов', () => {
		const tables = [table('hoard-1', 'hoard'), table('hoard-2', 'hoard'), table('gem', 'gemstones')];
		expect(ids(filterRandomTables(tables, 'treasure', {idPrefixes: ['hoard-', 'gem']}))).toEqual([
			'hoard-1',
			'hoard-2',
			'gem',
		]);
	});

	it('для вдохновения различает редакцию по первой книге источника', () => {
		const tables = [table('old', 'world', 'DMG'), table('next', 'world', 'XDMG'), table('unknown', 'world')];
		expect(ids(filterRandomTables(tables, 'inspiration', {edition: '2014'}))).toEqual(['old']);
		expect(ids(filterRandomTables(tables, 'inspiration', {edition: '2024'}))).toEqual(['next']);
	});

	it('для сокровищ 2014 редакции берёт таблицы dmg2014 и самоцветы', () => {
		const tables = [
			table('dmg2014-hoard-1', 'hoard', 'DMG'),
			table('gemstones-50', 'gemstones', 'XDMG'),
			table('arcana-rare', 'magic-items', 'XDMG'),
		];
		expect(ids(filterRandomTables(tables, 'treasure', {edition: '2014'}))).toEqual([
			'dmg2014-hoard-1',
			'gemstones-50',
		]);
	});

	it('для сокровищ 2024 редакции убирает таблицы dmg2014', () => {
		const tables = [
			table('dmg2014-hoard-1', 'hoard', 'DMG'),
			table('dmg2014-gemstones-10', 'gemstones', 'DMG'),
			table('gemstones-50', 'gemstones', 'XDMG'),
			table('arcana-rare', 'magic-items', 'XDMG'),
		];
		expect(ids(filterRandomTables(tables, 'treasure', {edition: '2024'}))).toEqual(['gemstones-50', 'arcana-rare']);
	});

	it('применяет темы, когда редакция не 2014', () => {
		const tables = [
			table('arcana', 'magic-items', 'XDMG', 'arcana'),
			table('relics', 'magic-items', 'XDMG', 'relics'),
			table('without-theme', 'magic-items', 'XDMG'),
		];
		expect(ids(filterRandomTables(tables, 'treasure', {edition: '2024', themes: ['arcana', 'relics']}))).toEqual([
			'arcana',
			'relics',
		]);
		expect(ids(filterRandomTables(tables, 'treasure', {themes: ['arcana']}))).toEqual(['arcana']);
	});

	it('игнорирует темы для 2014 редакции', () => {
		const tables = [
			table('gemstones-arcana', 'gemstones', 'XDMG', 'arcana'),
			table('gemstones-relics', 'gemstones', 'XDMG', 'relics'),
		];
		expect(ids(filterRandomTables(tables, 'treasure', {edition: '2014', themes: ['arcana']}))).toEqual([
			'gemstones-arcana',
			'gemstones-relics',
		]);
	});

	it('сортирует вдохновение по порядку групп и держит порядок внутри группы', () => {
		const tables = [
			table('dungeon-2', 'dungeon'),
			table('world', 'world'),
			table('npc', 'npc'),
			table('dungeon-1', 'dungeon'),
		];
		expect(ids(filterRandomTables(tables, 'inspiration'))).toEqual(['world', 'npc', 'dungeon-2', 'dungeon-1']);
	});

	it('сортирует сокровища 2014 редакции по порядку групп и держит порядок внутри группы', () => {
		const tables = [
			table('dmg2014-magic-2', 'magic-items'),
			table('dmg2014-hoard', 'hoard'),
			table('gemstones', 'gemstones'),
			table('dmg2014-individual', 'individual'),
			table('dmg2014-magic-1', 'magic-items'),
		];
		expect(ids(filterRandomTables(tables, 'treasure', {edition: '2014'}))).toEqual([
			'dmg2014-individual',
			'dmg2014-hoard',
			'gemstones',
			'dmg2014-magic-2',
			'dmg2014-magic-1',
		]);
	});
});

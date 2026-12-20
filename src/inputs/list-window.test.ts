import {describe, expect, it} from 'vitest';
import {sliceWindow} from './list-window';

const rows = ['a', 'b', 'c', 'd', 'e', 'f'].map((id) => ({id}));
const ids = (list: Array<{id: string}>) => list.map((row) => row.id);

describe('sliceWindow', () => {
	it('берёт окно вокруг первой записи', () => {
		expect(ids(sliceWindow(rows, {around: 'a', before: 2, limit: 3}))).toEqual(['a', 'b', 'c']);
	});

	it('берёт окно вокруг средней записи', () => {
		expect(ids(sliceWindow(rows, {around: 'd', before: 2, limit: 4}))).toEqual(['b', 'c', 'd', 'e']);
	});

	it('берёт окно вокруг последней записи', () => {
		expect(ids(sliceWindow(rows, {around: 'f', before: 2, limit: 4}))).toEqual(['d', 'e', 'f']);
	});

	it('начинает список сначала, когда before больше индекса записи', () => {
		expect(ids(sliceWindow(rows, {around: 'b', before: 10, limit: 3}))).toEqual(['a', 'b', 'c']);
	});

	it('возвращает весь список, когда limit больше списка', () => {
		expect(ids(sliceWindow(rows, {around: 'a', before: 0, limit: 100}))).toEqual(ids(rows));
	});

	it('для несуществующего around возвращает первые limit записей', () => {
		expect(ids(sliceWindow(rows, {around: 'missing', before: 2, limit: 3}))).toEqual(['a', 'b', 'c']);
	});

	it('без window возвращает весь список', () => {
		expect(sliceWindow(rows)).toBe(rows);
		expect(sliceWindow(rows, null)).toBe(rows);
	});

	it('для пустого списка возвращает пустой список', () => {
		expect(sliceWindow([], {around: 'a', before: 2, limit: 3})).toEqual([]);
	});
});

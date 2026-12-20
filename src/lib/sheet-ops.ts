import {GraphQLError} from 'graphql';

/** элемент массива по его полю-идентификатору: снаряжение по key, журнал по id */
type ItemSeg = {field: string; id: string};
type PathSeg = string | ItemSeg;

/**
 * правка бланка, которую присылает бой: число прибавляется к текущему (ячейки, использования, количество), так две
 * правки с разных устройств не затирают друг друга; остальное ставится, убирается, добавляется или удаляется по месту
 */
export type SheetOp =
	| {op: 'add'; path: PathSeg[]; delta: number}
	| {op: 'set'; path: PathSeg[]; value: unknown}
	| {op: 'unset'; path: PathSeg[]}
	| {op: 'insert'; path: PathSeg[]; value: unknown}
	| {op: 'remove'; path: PathSeg[]};

const MAX_OPS = 300;
const MAX_DEPTH = 12;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	!!value && typeof value === 'object' && !Array.isArray(value);

const isItemSeg = (seg: unknown): seg is ItemSeg =>
	isRecord(seg) && typeof seg.field === 'string' && typeof seg.id === 'string';

const isSafeKey = (key: string) => key !== '__proto__' && key !== 'constructor' && key !== 'prototype';

function checkPath(path: unknown): PathSeg[] {
	if (!Array.isArray(path) || !path.length || path.length > MAX_DEPTH)
		throw new GraphQLError('Неверная правка бланка');
	for (const seg of path) {
		if (typeof seg === 'string' ? !isSafeKey(seg) : !isItemSeg(seg) || !isSafeKey(seg.field)) {
			throw new GraphQLError('Неверная правка бланка');
		}
	}
	return path as PathSeg[];
}

/** правки из запроса: только известные виды и безопасные пути */
export function checkSheetOps(raw: unknown): SheetOp[] {
	if (!Array.isArray(raw) || raw.length > MAX_OPS) throw new GraphQLError('Неверная правка бланка');
	return raw.map((item) => {
		if (!isRecord(item)) throw new GraphQLError('Неверная правка бланка');
		const path = checkPath(item.path);
		switch (item.op) {
			case 'add':
				if (typeof item.delta !== 'number' || !Number.isFinite(item.delta)) {
					throw new GraphQLError('Неверная правка бланка');
				}
				return {op: 'add', path, delta: item.delta};
			case 'set':
			case 'insert':
				return {op: item.op, path, value: item.value};
			case 'unset':
			case 'remove':
				return {op: item.op, path};
			default:
				throw new GraphQLError('Неверная правка бланка');
		}
	});
}

/** контейнер по пути: недостающие словари создаются, недостающий элемент массива — правка пропускается */
function containerOf(root: Record<string, unknown>, path: PathSeg[], create: boolean): unknown {
	let node: unknown = root;
	for (const seg of path) {
		if (typeof seg === 'string') {
			if (!isRecord(node)) return undefined;
			if (node[seg] === undefined && create) node[seg] = {};
			node = node[seg];
		} else {
			if (!Array.isArray(node)) return undefined;
			node = node.find((item) => isRecord(item) && item[seg.field] === seg.id);
		}
	}
	return node;
}

/** правки по очереди поверх текущего бланка; меняет data на месте */
export function applySheetOps(data: Record<string, unknown>, ops: SheetOp[]) {
	for (const op of ops) {
		const last = op.path[op.path.length - 1];
		const parentPath = op.path.slice(0, -1);
		if (op.op === 'insert') {
			const target = containerOf(data, parentPath, true);
			if (!isRecord(target) || typeof last !== 'string') continue;
			const list = Array.isArray(target[last]) ? (target[last] as unknown[]) : [];
			const value = op.value;
			const identity = isRecord(value)
				? ['key', 'id'].find((field) => typeof value[field] === 'string')
				: undefined;
			const exists =
				identity &&
				isRecord(value) &&
				list.some((item) => isRecord(item) && item[identity] === value[identity]);
			if (!exists) target[last] = [...list, value];
			continue;
		}
		if (op.op === 'remove') {
			const target = containerOf(data, parentPath, false);
			if (!Array.isArray(target) || typeof last === 'string') continue;
			const index = target.findIndex((item) => isRecord(item) && item[last.field] === last.id);
			if (index >= 0) target.splice(index, 1);
			continue;
		}
		if (typeof last !== 'string') continue;
		const parent = containerOf(data, parentPath, op.op !== 'unset');
		if (!isRecord(parent)) continue;
		if (op.op === 'add') {
			const current = parent[last];
			parent[last] = (typeof current === 'number' ? current : 0) + op.delta;
		} else if (op.op === 'set') {
			parent[last] = op.value;
		} else {
			delete parent[last];
		}
	}
}

import {EntityManager, In} from 'typeorm';

import {CampaignTransfer} from '../entity/campaign/CampaignTransfer';
import {CharacterSheet} from '../entity/character/CharacterSheet';

const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];

/** предмет возвращается новой записью на себя, как при отказе получателя в бланке */
function withReturnedItem(data: any, payload: any, key: string) {
	const equipment = Array.isArray(data?.equipment) ? data.equipment : [];
	const customItems = Array.isArray(data?.customItems) ? data.customItems : [];
	const custom = payload?.customItem;
	return {
		...data,
		equipment: [
			...equipment,
			{
				key,
				itemId: String(payload?.itemId || ''),
				quantity: Number(payload?.quantity) || 0,
				...(payload?.choices ? {choices: payload.choices} : null),
				...(payload?.weight ? {weight: payload.weight} : null),
			},
		],
		...(custom?.id && !customItems.some((item: any) => item?.id === custom.id)
			? {customItems: [...customItems, custom]}
			: null),
	};
}

/** монеты возвращаются на себя, как при отказе получателя в бланке */
function withReturnedCoins(data: any, payload: any) {
	return {
		...data,
		coins: Object.fromEntries(
			COINS.map((coin) => [coin, (Number(data?.coins?.[coin]) || 0) + (Number(payload?.coins?.[coin]) || 0)]),
		),
	};
}

const RETURNED_TRANSFERS_KEPT = 50;

/**
 * вернуть в бланк отправителя содержимое несостоявшейся передачи; номер передачи остаётся в данных бланка,
 * чтобы одновременный серверный и локальный возврат слились как одно изменение, а не как два предмета или две монеты
 */
export function withReturnedTransfer(data: any, transfer: CampaignTransfer) {
	const returned =
		transfer.kind === 'item'
			? withReturnedItem(data, transfer.payload, transfer.id)
			: transfer.kind === 'coins'
				? withReturnedCoins(data, transfer.payload)
				: data;
	if (returned === data) return data;
	const known = Array.isArray(data?.returnedTransfers)
		? data.returnedTransfers.filter((id: any) => id !== transfer.id)
		: [];
	return {...returned, returnedTransfers: [...known, transfer.id].slice(-RETURNED_TRANSFERS_KEPT)};
}

/**
 * передачи уходящего бланка закрываются до того, как получатель успеет принять уже недоступное;
 * предметы и монеты из исходящих возвращаются в данные бланка тем же способом, что при отказе получателя
 */
export async function closeSheetTransfers(
	manager: EntityManager,
	sheetId: string,
	campaignId: string,
	returnItems: boolean,
): Promise<{userId: string; version: number} | null> {
	const sheets = manager.getRepository(CharacterSheet);
	const transfers = manager.getRepository(CampaignTransfer);
	const sheet = await sheets
		.createQueryBuilder('sheet')
		.setLock('pessimistic_write')
		.where('sheet.id = :sheetId', {sheetId})
		.getOne();
	const outgoing = await transfers.find({
		where: {campaignId, fromSheetId: sheetId, status: In(['pending', 'declined'])},
	});
	let data = sheet?.data;
	let returned = false;
	for (const transfer of outgoing) {
		const status = transfer.status === 'pending' ? 'cancelled' : 'closed';
		const {affected} = await transfers.update({id: transfer.id, status: transfer.status}, {status});
		if (!affected) continue;
		const next = returnItems && sheet ? withReturnedTransfer(data, transfer) : data;
		returned = returned || next !== data;
		data = next;
	}
	await transfers.update({campaignId, toSheetId: sheetId, status: 'pending'}, {status: 'declined'});
	if (sheet && returned) {
		sheet.data = data;
		sheet.version += 1;
		await sheets.save(sheet);
	}
	return sheet && returned ? {userId: sheet.userId, version: sheet.version} : null;
}

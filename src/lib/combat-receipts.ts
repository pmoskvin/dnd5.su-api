import {GraphQLError} from 'graphql';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {Encounter} from '../entity/campaign/Encounter';
import {UsersDataSource} from '../users-data-source';

/**
 * квитанция обработанного запроса боя: клиент шлёт номер запроса и при обрыве связи повторяет его с тем же номером;
 * сервер, если уже обработал этот номер, ничего не делает заново и возвращает прежний ответ. Хранится строкой
 * combat_request вида receipt — новой таблицы и колонок не нужно
 */
const RECEIPT = 'receipt';
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function checkRequestId(requestId: string | null | undefined) {
	if (requestId && !UUID.test(requestId)) throw new GraphQLError('Неверный номер запроса');
	return requestId || undefined;
}

/**
 * запрос сделан в другом ходу: раунд и чей ход сменились — повтор из устаревшей вкладки ничего не делает. Ход —
 * «раунд:номер хода», клиент фиксирует его при первом нажатии и повторяет вместе с номером запроса
 */
export function assertSameTurn(encounter: Encounter, turn: string | null | undefined, sourceKey?: string | null) {
	if (!turn) return;
	if (turn === `${encounter.round}:${encounter.turnIndex}`) return;
	/** номер хода сдвинулся, потому что выбыл тот, кто ходит раньше, — а тот, от чьего имени запрос, всё ещё ходит */
	const stillActing =
		!!sourceKey && turn.split(':')[0] === String(encounter.round) && encounter.active.includes(sourceKey);
	if (!stillActing) {
		throw new GraphQLError('Ход уже сменился: запрос из прошлого хода не выполнен');
	}
}

/** прежний ответ на этот номер в этой сцене, если запрос уже обработан */
export async function receiptAnswer<T>(encounterId: string, requestId: string | undefined): Promise<T | undefined> {
	if (!requestId) return undefined;
	const receipt = await CombatRequest.findOne({where: {id: requestId, encounterId, kind: RECEIPT as never}});
	return receipt ? (receipt.answer?.result as T) : undefined;
}

/** сцена и квитанция записываются вместе: либо обработано и записано, либо ничего — повтор тогда выполнится заново */
export async function saveWithReceipt(encounter: Encounter, requestId: string | undefined, result: unknown) {
	if (!requestId) {
		await encounter.save();
		return;
	}
	await UsersDataSource.transaction(async (manager) => {
		await manager.save(encounter);
		await manager.save(
			CombatRequest.create({
				id: requestId,
				encounterId: encounter.id,
				kind: RECEIPT as never,
				targetKey: '',
				payload: {},
				status: 'done',
				answer: {result},
			}),
		);
	});
}

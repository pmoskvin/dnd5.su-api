import {GraphQLError} from 'graphql';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {Encounter} from '../entity/campaign/Encounter';
import {Campaign} from '../entity/campaign/Campaign';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {UsersDataSource} from '../users-data-source';
import {publishCampaignChange, publishSheetChange} from './sheet-events';
import {applySheetOps, SheetOp} from './sheet-ops';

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
		throw new GraphQLError('Ход уже сменился: запрос из прошлого хода не выполнен', {
			extensions: {code: 'STALE_TURN'},
		});
	}
}

/** прежний ответ на этот номер в этой сцене, если запрос уже обработан */
export async function receiptAnswer<T>(encounterId: string, requestId: string | undefined): Promise<T | undefined> {
	if (!requestId) return undefined;
	const receipt = await CombatRequest.findOne({where: {id: requestId, encounterId, kind: RECEIPT as never}});
	return receipt ? (receipt.answer?.result as T) : undefined;
}

/** правки бланков, присланные вместе с запросом боя: пишутся той же транзакцией, что и сцена */
const pendingSheets = new WeakMap<Encounter, {sheetId: string; userId: string; ops: SheetOp[]}[]>();

/** правка бланка игрока ждёт записи сцены: ячейки, использования, боеприпасы того же действия */
export function queueSheetOps(encounter: Encounter, sheetId: string, userId: string, ops: SheetOp[]) {
	if (!ops.length) return;
	pendingSheets.set(encounter, [...(pendingSheets.get(encounter) || []), {sheetId, userId, ops}]);
}

const nameOf = (data: any) => (typeof data?.name === 'string' ? data.name.slice(0, 255) : '');

/**
 * сцена, квитанция и правки бланков записываются вместе: либо обработано и записано всё, либо ничего — повтор тогда
 * выполнится заново; бланк перечитывается под блокировкой, правки ложатся поверх того, что сохранили устройства;
 * together — то, что пишется вместе со сценой: отвеченный вопрос боя
 */
export async function saveWithReceipt(
	encounter: Encounter,
	requestId: string | undefined,
	result: unknown,
	together: CombatRequest[] = [],
) {
	const sheets = pendingSheets.get(encounter) || [];
	pendingSheets.delete(encounter);
	if (!requestId && !sheets.length && !together.length) {
		await encounter.save();
		return;
	}
	const saved: {id: string; userId: string; version: number}[] = [];
	await UsersDataSource.transaction(async (manager) => {
		await manager.save(encounter);
		for (const entity of together) await manager.save(entity);
		for (const {sheetId, userId, ops} of sheets) {
			const sheet = await manager
				.getRepository(CharacterSheet)
				.createQueryBuilder('sheet')
				.where('sheet.id = :sheetId AND sheet.userId = :userId', {sheetId, userId})
				.setLock('pessimistic_write')
				.getOne();
			if (!sheet) continue;
			const data = (sheet.data && typeof sheet.data === 'object' ? sheet.data : {}) as Record<string, unknown>;
			applySheetOps(data, ops);
			await manager
				.getRepository(CharacterSheet)
				.update({id: sheet.id}, {data: data as any, name: nameOf(data), version: () => 'version + 1'});
			saved.push({id: sheet.id, userId: sheet.userId, version: sheet.version + 1});
		}
		if (requestId) {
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
		}
	});
	if (!saved.length) return;
	for (const sheet of saved)
		publishSheetChange([sheet.userId], {id: sheet.id, version: sheet.version, clientId: null});
	const campaign = await Campaign.findOne({where: {id: encounter.campaignId}, select: {id: true, masterId: true}});
	if (campaign) publishCampaignChange([campaign.masterId], campaign.id);
}

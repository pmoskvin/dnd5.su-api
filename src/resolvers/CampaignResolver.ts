import {randomInt} from 'crypto';
import {GraphQLError} from 'graphql';
import {In} from 'typeorm';
import {Arg, Authorized, Ctx, Field, Mutation, ObjectType, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Any} from '../Any';
import {Campaign} from '../entity/campaign/Campaign';
import {CampaignTransfer, TRANSFER_KINDS, TransferKind} from '../entity/campaign/CampaignTransfer';
import {CombatLog} from '../entity/campaign/CombatLog';
import {CombatRequest} from '../entity/campaign/CombatRequest';
import {Encounter} from '../entity/campaign/Encounter';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {User} from '../entity/User';
import {Context} from '../lib/context.interface';
import {closeSheetTransfers, withReturnedTransfer} from '../lib/campaign-transfers';
import {checkRequestId} from '../lib/combat-receipts';
import {refreshRunningEncounter} from '../lib/encounter-roster';
import {publishCampaignChange, publishSheetChange} from '../lib/sheet-events';
import {UsersDataSource} from '../users-data-source';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const CODE_LENGTH = 6;
const MASTER_NAME = 'Мастер';
const RECENT_TRANSFERS = 50;

@ObjectType()
class CampaignMember {
	@Field()
	sheetId: string;

	/** имя персонажа */
	@Field()
	name: string;

	/** ник игрока: только мастеру */
	@Field({nullable: true})
	playerName?: string;

	/** виды костей, которые у персонажа уже есть или ждут ответа: второй такой ему не дать */
	@Field(() => [String])
	heldDice: string[];
}

@ObjectType()
class CampaignInfo {
	@Field()
	id: string;

	@Field()
	title: string;

	@Field({nullable: true})
	description?: string;

	@Field()
	masterName: string;

	@Field()
	critRule: string;

	@Field()
	surpriseRule: string;
}

/** компания глазами игрока: участники без подробностей и передачи его бланка */
@ObjectType()
class SheetCampaign {
	@Field(() => CampaignInfo)
	campaign: CampaignInfo;

	@Field(() => [CampaignMember])
	members: CampaignMember[];

	/** ждут ответа этого бланка */
	@Field(() => [CampaignTransfer])
	incoming: CampaignTransfer[];

	/** отправленные этим бланком и ещё не закрытые: ждут ответа или отклонены и ждут возврата */
	@Field(() => [CampaignTransfer])
	outgoing: CampaignTransfer[];
}

/** компания глазами мастера: бланки целиком для сводки и последние передачи */
@ObjectType()
class MasterCampaign {
	@Field(() => Campaign)
	campaign: Campaign;

	@Field(() => [CampaignMember])
	members: CampaignMember[];

	@Field(() => [CharacterSheet])
	sheets: CharacterSheet[];

	@Field(() => [CampaignTransfer])
	transfers: CampaignTransfer[];
}

const COINS = ['cp', 'sp', 'ep', 'gp', 'pp'];

const canonicalPayload = (value: any): any => {
	if (Array.isArray(value)) return value.map(canonicalPayload);
	if (!value || typeof value !== 'object') return value;
	return Object.fromEntries(
		Object.keys(value)
			.sort()
			.map((key) => [key, canonicalPayload(value[key])]),
	);
};

/** уменьшает монеты в одном месте бланка; место — ключ вместилища, пустая строка — на персонаже */
function takeCoins(data: any, payload: any) {
	const place = typeof payload?.place === 'string' ? payload.place : '';
	const amounts = payload?.coins || {};
	const current = {...(place ? data?.containerCoins?.[place] : data?.coins)};
	for (const coin of COINS) {
		const wanted = Number(amounts?.[coin]) || 0;
		if (!Number.isInteger(wanted) || wanted < 0) throw new GraphQLError('Неверное количество монет');
		const owned = Number(current[coin]) || 0;
		if (wanted > owned) throw new GraphQLError('Столько монет у персонажа нет');
		current[coin] = owned - wanted;
	}
	if (!place) return {...data, coins: current};
	const containerCoins = {...(data?.containerCoins || {})};
	if (COINS.some((coin) => current[coin])) containerCoins[place] = current;
	else delete containerCoins[place];
	return {...data, containerCoins};
}

/** уменьшает переданные записи снаряжения; опустевшие убираются, содержимое вынутого вместилища остаётся на персонаже */
function takeItems(data: any, payload: any) {
	const quantity = Number(payload?.quantity);
	if (!Number.isInteger(quantity) || quantity < 1) throw new GraphQLError('Неверное количество предметов');
	const keys = Array.isArray(payload?.entryKeys) ? payload.entryKeys.map(String) : [];
	const entries = Array.isArray(data?.equipment) ? data.equipment : [];
	const fits = (entry: any) => (keys.length ? keys.includes(String(entry?.key)) : entry?.itemId === payload?.itemId);
	const owned = entries
		.filter((entry: any) => fits(entry) && entry?.itemId === payload?.itemId)
		.reduce((total: number, entry: any) => total + (Number(entry?.quantity) || 0), 0);
	if (owned < quantity) throw new GraphQLError('Столько таких предметов у персонажа нет');
	let left = quantity;
	const removed: string[] = [];
	const equipment = entries.flatMap((entry: any) => {
		if (!left || !fits(entry) || entry?.itemId !== payload?.itemId) return [entry];
		const taken = Math.min(left, Number(entry?.quantity) || 0);
		left -= taken;
		if (taken < entry.quantity) return [{...entry, quantity: entry.quantity - taken}];
		removed.push(String(entry.key));
		return [];
	});
	if (left) throw new GraphQLError('Столько таких предметов у персонажа нет');
	return {
		...data,
		equipment: equipment.map((entry: any) =>
			entry?.containerKey && removed.includes(String(entry.containerKey))
				? {...entry, containerKey: undefined}
				: entry,
		),
		attunement: (Array.isArray(data?.attunement) ? data.attunement : []).filter(
			(key: string) => !removed.includes(key),
		),
	};
}

/** списание передаваемого из бланка отправителя в той же транзакции, где создаётся передача */
function takeStock(data: any, kind: string, payload: any) {
	if (kind === 'coins') return takeCoins(data, payload);
	if (kind === 'item') return takeItems(data, payload);
	return data;
}

const heldDice = (sheet: CharacterSheet, pending: CampaignTransfer[]) => [
	...new Set([
		...((sheet.data?.grantedDice || []) as {kind: string}[]).map(({kind}) => kind),
		...pending
			.filter((transfer) => transfer.toSheetId === sheet.id && transfer.kind === 'die')
			.map((transfer) => String(transfer.payload?.kind)),
	]),
];

@Resolver()
@Service()
export class CampaignResolver {
	@Authorized()
	@Query(() => [Campaign])
	async myCampaigns(@Ctx() {user}: Context) {
		return Campaign.find({where: {masterId: user!.id}, order: {updatedAt: 'DESC'}});
	}

	@Authorized()
	@Query(() => MasterCampaign)
	async campaign(@Arg('id') id: string, @Ctx() {user}: Context): Promise<MasterCampaign> {
		const campaign = await this.findMastered(id, user!.id);
		const sheets = await CharacterSheet.find({where: {campaignId: id}, order: {name: 'ASC'}});
		const transfers = await CampaignTransfer.find({
			where: {campaignId: id},
			order: {createdAt: 'DESC'},
			take: RECENT_TRANSFERS,
		});
		return {campaign, sheets, members: await this.members(sheets, true), transfers};
	}

	@Authorized()
	@Query(() => SheetCampaign, {nullable: true})
	async sheetCampaign(@Arg('sheetId') sheetId: string, @Ctx() {user}: Context): Promise<SheetCampaign | null> {
		const sheet = await this.findOwnSheet(sheetId, user!.id);
		if (!sheet.campaignId) return null;
		const campaign = await Campaign.findOne({where: {id: sheet.campaignId}});
		if (!campaign) return null;
		const master = await User.findOne({where: {id: campaign.masterId}});
		const sheets = await CharacterSheet.find({where: {campaignId: campaign.id}, order: {name: 'ASC'}});
		const incoming = await CampaignTransfer.find({
			where: {toSheetId: sheetId, status: 'pending'},
			order: {createdAt: 'ASC'},
		});
		const outgoing = await CampaignTransfer.find({
			where: {fromSheetId: sheetId, status: In(['pending', 'declined'])},
			order: {createdAt: 'ASC'},
		});
		return {
			campaign: {
				id: campaign.id,
				title: campaign.title,
				description: campaign.description,
				masterName: master?.nickname || MASTER_NAME,
				critRule: campaign.critRule,
				surpriseRule: campaign.surpriseRule,
			},
			members: await this.members(sheets, false),
			incoming,
			outgoing,
		};
	}

	@Authorized()
	@Mutation(() => Campaign)
	async createCampaign(
		@Arg('title') title: string,
		@Arg('description', () => String, {nullable: true}) description: string | null,
		@Ctx() {user}: Context,
	) {
		const campaign = Campaign.create({
			masterId: user!.id,
			title: this.cleanTitle(title),
			description: description?.trim() || undefined,
			code: await this.uniqueCode(),
		});
		return campaign.save();
	}

	@Authorized()
	@Mutation(() => Campaign)
	async updateCampaign(
		@Arg('id') id: string,
		@Arg('title') title: string,
		@Arg('description', () => String, {nullable: true}) description: string | null,
		@Arg('critRule', () => String, {nullable: true}) critRule: string | null,
		@Arg('surpriseRule', () => String, {nullable: true}) surpriseRule: string | null,
		@Arg('rollMonsterHp', () => Boolean, {nullable: true}) rollMonsterHp: boolean | null,
		@Arg('groupInitiative', () => Boolean, {nullable: true}) groupInitiative: boolean | null,
		@Ctx() {user}: Context,
	) {
		const campaign = await this.findMastered(id, user!.id);
		campaign.title = this.cleanTitle(title);
		campaign.description = description?.trim() || undefined;
		if (critRule) campaign.critRule = critRule === 'max' ? 'max' : 'double';
		if (surpriseRule) campaign.surpriseRule = surpriseRule === 'skipTurn' ? 'skipTurn' : 'disadvantage';
		if (rollMonsterHp != null) campaign.rollMonsterHp = rollMonsterHp;
		if (groupInitiative != null) campaign.groupInitiative = groupInitiative;
		await campaign.save();
		await this.notify(campaign);
		return campaign;
	}

	/** новый код: старый перестаёт подключать бланки */
	@Authorized()
	@Mutation(() => Campaign)
	async renewCampaignCode(@Arg('id') id: string, @Ctx() {user}: Context) {
		const campaign = await this.findMastered(id, user!.id);
		campaign.code = await this.uniqueCode();
		return campaign.save();
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deleteCampaign(@Arg('id') id: string, @Ctx() {user}: Context) {
		const campaign = await this.findMastered(id, user!.id);
		const userIds = await this.memberUserIds(campaign);
		await CharacterSheet.update({campaignId: id}, {campaignId: null as any});
		await CampaignTransfer.delete({campaignId: id});
		const encounters = await Encounter.find({where: {campaignId: id}, select: {id: true}});
		const encounterIds = encounters.map((encounter) => encounter.id);
		if (encounterIds.length) {
			await CombatLog.delete({encounterId: In(encounterIds)});
			await CombatRequest.delete({encounterId: In(encounterIds)});
		}
		await Encounter.delete({campaignId: id});
		await campaign.remove();
		publishCampaignChange(userIds, id);
		return true;
	}

	@Authorized()
	@Mutation(() => CampaignInfo)
	async joinCampaign(@Arg('sheetId') sheetId: string, @Arg('code') code: string, @Ctx() {user}: Context) {
		const sheet = await this.findOwnSheet(sheetId, user!.id);
		const campaign = await Campaign.findOne({where: {code: code.trim().toUpperCase()}});
		if (!campaign) throw new GraphQLError('Компании с таким кодом нет');
		const previous = sheet.campaignId;
		await CharacterSheet.update({id: sheetId}, {campaignId: campaign.id});
		if (previous && previous !== campaign.id) await this.leave(sheetId, previous);
		await refreshRunningEncounter(campaign.id);
		await this.notify(campaign);
		const master = await User.findOne({where: {id: campaign.masterId}});
		return {
			id: campaign.id,
			title: campaign.title,
			description: campaign.description,
			masterName: master?.nickname || MASTER_NAME,
			critRule: campaign.critRule,
			surpriseRule: campaign.surpriseRule,
		};
	}

	@Authorized()
	@Mutation(() => Boolean)
	async leaveCampaign(@Arg('sheetId') sheetId: string, @Ctx() {user}: Context) {
		const sheet = await this.findOwnSheet(sheetId, user!.id);
		if (sheet.campaignId) await this.leave(sheetId, sheet.campaignId);
		return true;
	}

	@Authorized()
	@Mutation(() => Boolean)
	async removeFromCampaign(
		@Arg('campaignId') campaignId: string,
		@Arg('sheetId') sheetId: string,
		@Ctx() {user}: Context,
	) {
		await this.findMastered(campaignId, user!.id);
		const sheet = await CharacterSheet.findOne({where: {id: sheetId, campaignId}});
		if (!sheet) throw new GraphQLError('Бланка нет в компании');
		await this.leave(sheetId, campaignId);
		publishCampaignChange([sheet.userId], campaignId);
		return true;
	}

	@Authorized()
	@Mutation(() => CampaignTransfer)
	async sendTransfer(
		@Arg('campaignId') campaignId: string,
		@Arg('fromSheetId', () => String, {nullable: true}) fromSheetId: string | null,
		@Arg('toSheetId') toSheetId: string,
		@Arg('kind') kind: string,
		@Arg('payload', () => Any) payload: any,
		@Arg('requestId', () => String, {nullable: true}) rawRequestId: string | null,
		@Ctx() {user}: Context,
	) {
		if (!TRANSFER_KINDS.includes(kind as TransferKind)) throw new GraphQLError('Неизвестный вид передачи');
		const requestId = checkRequestId(rawRequestId);
		const receipt = async () => {
			if (!requestId) return null;
			const existing = await CampaignTransfer.findOne({where: {id: requestId}});
			if (!existing) return null;
			const same =
				existing.campaignId === campaignId &&
				(existing.fromSheetId || null) === (fromSheetId || null) &&
				existing.toSheetId === toSheetId &&
				existing.kind === kind &&
				JSON.stringify(canonicalPayload(existing.payload)) === JSON.stringify(canonicalPayload(payload));
			if (!same) throw new GraphQLError('Номер запроса уже использован');
			if (existing.fromSheetId) await this.findOwnSheet(existing.fromSheetId, user!.id);
			else await this.findMastered(existing.campaignId, user!.id);
			return existing;
		};
		const repeated = await receipt();
		if (repeated) return repeated;
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (!campaign) throw new GraphQLError('Компания не найдена');
		let fromName = MASTER_NAME;
		if (fromSheetId) {
			const from = await this.findOwnSheet(fromSheetId, user!.id);
			if (from.campaignId !== campaignId) throw new GraphQLError('Ваш бланк не в этой компании');
			fromName = from.name || 'Персонаж без имени';
		} else if (campaign.masterId !== user!.id) {
			throw new GraphQLError('Передавать без бланка может только мастер');
		}

		let transfer: CampaignTransfer | undefined;
		let sender: CharacterSheet | undefined;
		try {
			transfer = await UsersDataSource.transaction(async (manager) => {
				const sheets = manager.getRepository(CharacterSheet);
				const transfers = manager.getRepository(CampaignTransfer);
				const sheetIds = [...new Set([fromSheetId, toSheetId].filter(Boolean) as string[])].sort();
				const locked = new Map<string, CharacterSheet>();
				for (const sheetId of sheetIds) {
					const sheet = await sheets
						.createQueryBuilder('sheet')
						.setLock('pessimistic_write')
						.where('sheet.id = :sheetId', {sheetId})
						.getOne();
					if (sheet) locked.set(sheetId, sheet);
				}
				if (fromSheetId) {
					const from = locked.get(fromSheetId);
					if (!from || from.campaignId !== campaignId) throw new GraphQLError('Ваш бланк не в этой компании');
					if (kind === 'item' || kind === 'coins') {
						from.data = takeStock(from.data, kind, payload);
						from.version += 1;
						await sheets.save(from);
						sender = from;
					}
				}
				const to = locked.get(toSheetId);
				if (!to || to.campaignId !== campaignId) throw new GraphQLError('Получателя нет в компании');
				if (kind === 'die') {
					const pending = await transfers.find({where: {toSheetId, kind: 'die', status: 'pending'}});
					if (heldDice(to, pending).includes(String(payload?.kind))) {
						throw new GraphQLError(`У персонажа «${to.name}» уже есть ${payload?.title || 'такая кость'}`);
					}
				}
				return transfers.save(
					transfers.create({
						...(requestId ? {id: requestId} : null),
						campaignId,
						fromSheetId: fromSheetId || undefined,
						fromName,
						toSheetId,
						kind,
						payload,
						status: 'pending',
					}),
				);
			});
		} catch (error) {
			if ((error as {code?: string})?.code === 'ER_DUP_ENTRY') {
				const replayed = await receipt();
				if (replayed) return replayed;
			}
			throw error;
		}
		if (sender) publishSheetChange([sender.userId], {id: sender.id, version: sender.version});
		await this.notify(campaign);
		return transfer;
	}

	/** ответ получателя: принять или отказаться */
	@Authorized()
	@Mutation(() => CampaignTransfer)
	async resolveTransfer(@Arg('id') id: string, @Arg('accept') accept: boolean, @Ctx() {user}: Context) {
		const transfer = await CampaignTransfer.findOne({where: {id}});
		if (!transfer) throw new GraphQLError('Передача не найдена');
		await this.findOwnSheet(transfer.toSheetId, user!.id);
		if (transfer.status !== 'pending') throw new GraphQLError('На передачу уже ответили');
		const status = accept ? 'accepted' : 'declined';
		const {affected} = await CampaignTransfer.update({id, status: 'pending'}, {status});
		if (!affected) throw new GraphQLError('На передачу уже ответили');
		transfer.status = status;
		if (!accept || transfer.kind !== 'die') await this.notifyById(transfer.campaignId);
		return transfer;
	}

	/** отправитель отзывает ждущую передачу или забирает отклонённую назад; имущество возвращается той же транзакцией */
	@Authorized()
	@Mutation(() => CampaignTransfer)
	async closeTransfer(@Arg('id') id: string, @Ctx() {user}: Context) {
		const found = await CampaignTransfer.findOne({where: {id}});
		if (!found) throw new GraphQLError('Передача не найдена');
		if (found.fromSheetId) await this.findOwnSheet(found.fromSheetId, user!.id);
		else await this.findMastered(found.campaignId, user!.id);
		const wanted = found.status === 'pending' ? 'cancelled' : found.status === 'declined' ? 'closed' : null;
		if (!wanted) throw new GraphQLError('Передача уже закрыта');
		let sender: CharacterSheet | undefined;
		const transfer = await UsersDataSource.transaction(async (manager) => {
			const transfers = manager.getRepository(CampaignTransfer);
			const sheets = manager.getRepository(CharacterSheet);
			const current = await transfers.findOne({where: {id}});
			if (!current) throw new GraphQLError('Передача не найдена');
			const status = current.status === 'pending' ? 'cancelled' : current.status === 'declined' ? 'closed' : null;
			if (!status) throw new GraphQLError('Передача уже закрыта');
			const {affected} = await transfers.update({id, status: current.status}, {status});
			if (!affected) throw new GraphQLError('Передача уже закрыта');
			if (current.fromSheetId && (current.kind === 'item' || current.kind === 'coins')) {
				const sheet = await sheets
					.createQueryBuilder('sheet')
					.setLock('pessimistic_write')
					.where('sheet.id = :sheetId', {sheetId: current.fromSheetId})
					.getOne();
				if (!sheet) throw new GraphQLError('Лист персонажа не найден');
				sheet.data = withReturnedTransfer(sheet.data, current);
				sheet.version += 1;
				await sheets.save(sheet);
				sender = sheet;
			}
			current.status = status;
			return current;
		});
		if (sender) publishSheetChange([sender.userId], {id: sender.id, version: sender.version});
		await this.notifyById(transfer.campaignId);
		return transfer;
	}

	private async members(sheets: CharacterSheet[], forMaster: boolean): Promise<CampaignMember[]> {
		const pending = sheets.length
			? await CampaignTransfer.find({
					where: {toSheetId: In(sheets.map(({id}) => id)), kind: 'die', status: 'pending'},
				})
			: [];
		const players =
			forMaster && sheets.length ? await User.find({where: {id: In(sheets.map((sheet) => sheet.userId))}}) : [];
		return sheets.map((sheet) => ({
			sheetId: sheet.id,
			name: sheet.name || 'Персонаж без имени',
			playerName: players.find((player) => player.id === sheet.userId)?.nickname || undefined,
			heldDice: heldDice(sheet, pending),
		}));
	}

	private async leave(sheetId: string, campaignId: string) {
		const returned = await UsersDataSource.transaction(async (manager) => {
			const outcome = await closeSheetTransfers(manager, sheetId, campaignId, true);
			await manager.update(CharacterSheet, {id: sheetId}, {campaignId: null as any});
			return outcome;
		});
		if (returned) publishSheetChange([returned.userId], {id: sheetId, version: returned.version});
		await refreshRunningEncounter(campaignId);
		await this.notifyById(campaignId);
	}

	private async memberUserIds(campaign: Campaign) {
		const sheets = await CharacterSheet.find({where: {campaignId: campaign.id}, select: {userId: true}});
		return [campaign.masterId, ...sheets.map((sheet) => sheet.userId)];
	}

	private async notify(campaign: Campaign) {
		publishCampaignChange(await this.memberUserIds(campaign), campaign.id);
	}

	private async notifyById(campaignId: string) {
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (campaign) await this.notify(campaign);
	}

	private async findMastered(id: string, userId: string) {
		const campaign = await Campaign.findOne({where: {id, masterId: userId}});
		if (!campaign) throw new GraphQLError('Компания не найдена');
		return campaign;
	}

	private async findOwnSheet(id: string, userId: string) {
		const sheet = await CharacterSheet.findOne({where: {id, userId}});
		if (!sheet) throw new GraphQLError('Лист персонажа не найден');
		return sheet;
	}

	private cleanTitle(title: string) {
		const cleaned = title.trim().slice(0, 255);
		if (!cleaned) throw new GraphQLError('Укажите название компании');
		return cleaned;
	}

	private async uniqueCode(): Promise<string> {
		for (;;) {
			const code = Array.from({length: CODE_LENGTH}, () => CODE_ALPHABET[randomInt(CODE_ALPHABET.length)]).join(
				'',
			);
			if (!(await Campaign.findOne({where: {code}}))) return code;
		}
	}
}

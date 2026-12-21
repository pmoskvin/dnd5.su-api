import {GraphQLError} from 'graphql';
import {In} from 'typeorm';
import {Arg, Authorized, Ctx, Field, InputType, Int, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Campaign} from '../entity/campaign/Campaign';
import {CampaignCompanion, CompanionItem, CompanionSlot} from '../entity/campaign/CampaignCompanion';
import {Encounter} from '../entity/campaign/Encounter';
import {CharacterSheet} from '../entity/character/CharacterSheet';
import {Monster} from '../entity/monster/Monster';
import {dropCompanionAtZero, notifyCompanion, settleTimers} from '../lib/combat-pipeline';
import {Context} from '../lib/context.interface';
import {notifyEncounter, serialized} from '../lib/encounter-access';
import {refreshRunningEncounter} from '../lib/encounter-roster';
import {monsterHitPoints} from '../lib/monster-stats';

const MAX_COMPANIONS = 30;
const MAX_LIST = 200;

/** что меняет мастер: всё, кроме того, что ведёт игрок; ПЗ мастер тоже может поправить */
@InputType()
class CompanionPatch {
	@Field({nullable: true})
	name?: string;

	/** пустая строка — забрать спутника у игрока */
	@Field({nullable: true})
	ownerSheetId?: string;

	@Field(() => Int, {nullable: true})
	hp?: number;

	@Field(() => Int, {nullable: true})
	hpMax?: number;

	@Field(() => Int, {nullable: true})
	tempHp?: number;

	@Field(() => Int, {nullable: true})
	ac?: number;

	@Field(() => [String], {nullable: true})
	conditions?: string[];

	@Field({nullable: true})
	spellClassId?: string;

	@Field(() => [String], {nullable: true})
	spells?: string[];

	@Field(() => [CompanionSlot], {nullable: true})
	slots?: CompanionSlot[];

	@Field(() => [CompanionItem], {nullable: true})
	items?: CompanionItem[];

	@Field({nullable: true})
	notes?: string;
}

/** что ведёт игрок, которому отдан спутник */
const OWNER_FIELDS: (keyof CompanionPatch)[] = ['hp', 'tempHp', 'conditions', 'slots', 'items', 'notes'];

@Resolver()
@Service()
export class CompanionResolver {
	/** спутники компании: мастеру и игрокам компании */
	@Authorized()
	@Query(() => [CampaignCompanion])
	async campaignCompanions(@Arg('campaignId') campaignId: string, @Ctx() {user}: Context) {
		await this.access(campaignId, user!.id);
		return CampaignCompanion.find({where: {campaignId}, order: {createdAt: 'ASC'}});
	}

	@Authorized()
	@Mutation(() => CampaignCompanion)
	async createCompanion(
		@Arg('campaignId') campaignId: string,
		@Arg('monsterId') monsterId: string,
		@Arg('name', () => String, {nullable: true}) name: string | null,
		@Ctx() {user}: Context,
	) {
		const campaign = await this.access(campaignId, user!.id, true);
		if ((await CampaignCompanion.count({where: {campaignId}})) >= MAX_COMPANIONS) {
			throw new GraphQLError(`В компании не больше ${MAX_COMPANIONS} спутников`);
		}
		const monster = await Monster.findOne({where: {id: monsterId}, relations: {token: true}});
		if (!monster) throw new GraphQLError('Чудовище не найдено');
		const hp = monsterHitPoints(monster.hp, campaign.rollMonsterHp);
		const companion = await CampaignCompanion.create({
			campaignId,
			monsterId,
			name: name?.trim().slice(0, 255) || monster.title,
			tokenPath: monster.token?.path,
			hp,
			hpMax: hp,
			tempHp: 0,
			ac: monster.ac,
		}).save();
		await notifyCompanion(campaign);
		return companion;
	}

	/** мастер меняет что угодно; игрок-владелец — ПЗ, состояния, траты ячеек, предметы и заметки */
	@Authorized()
	@Mutation(() => CampaignCompanion)
	async updateCompanion(
		@Arg('id') id: string,
		@Arg('patch', () => CompanionPatch) patch: CompanionPatch,
		@Ctx() {user}: Context,
	) {
		const found = await CampaignCompanion.findOne({where: {id}});
		if (!found) throw new GraphQLError('Спутник не найден');
		const campaign = await this.access(found.campaignId, user!.id);
		const isMaster = campaign.masterId === user!.id;
		if (!isMaster) {
			const owner = found.ownerSheetId
				? await CharacterSheet.findOne({where: {id: found.ownerSheetId, userId: user!.id}})
				: null;
			if (!owner) throw new GraphQLError('Этого спутника ведёт не ваш персонаж');
			const extra = Object.keys(patch).filter(
				(key) =>
					patch[key as keyof CompanionPatch] != null && !OWNER_FIELDS.includes(key as keyof CompanionPatch),
			);
			if (extra.length) throw new GraphQLError('Это меняет только мастер');
		}
		const companion = await this.apply(found, patch, campaign);
		if (patch.ownerSheetId != null) await refreshRunningEncounter(campaign.id);
		else await this.syncEncounter(campaign, companion);
		await notifyCompanion(campaign);
		return companion;
	}

	@Authorized()
	@Mutation(() => Boolean)
	async deleteCompanion(@Arg('id') id: string, @Ctx() {user}: Context) {
		const companion = await CampaignCompanion.findOne({where: {id}});
		if (!companion) return true;
		const campaign = await this.access(companion.campaignId, user!.id, true);
		await companion.remove();
		await refreshRunningEncounter(campaign.id);
		await notifyCompanion(campaign);
		return true;
	}

	private async apply(companion: CampaignCompanion, patch: CompanionPatch, campaign: Campaign) {
		if (patch.name != null && patch.name.trim()) companion.name = patch.name.trim().slice(0, 255);
		if (patch.ownerSheetId != null) {
			if (patch.ownerSheetId) {
				const sheet = await CharacterSheet.findOne({where: {id: patch.ownerSheetId, campaignId: campaign.id}});
				if (!sheet) throw new GraphQLError('Этого персонажа нет в компании');
			}
			companion.ownerSheetId = patch.ownerSheetId || undefined;
		}
		if (patch.hpMax != null) companion.hpMax = Math.max(1, Math.min(9999, patch.hpMax));
		if (patch.hp != null) companion.hp = Math.max(0, Math.min(companion.hpMax, patch.hp));
		if (patch.tempHp != null) companion.tempHp = Math.max(0, Math.min(9999, patch.tempHp));
		if (patch.ac != null) companion.ac = Math.max(0, Math.min(99, patch.ac));
		if (patch.conditions) companion.conditions = [...new Set(patch.conditions)].slice(0, 20);
		if (patch.spellClassId != null) companion.spellClassId = patch.spellClassId || undefined;
		if (patch.spells) companion.spells = [...new Set(patch.spells)].slice(0, MAX_LIST);
		if (patch.slots) {
			companion.slots = patch.slots
				.filter((slot) => slot.level >= 1 && slot.level <= 9 && slot.max > 0)
				.map((slot) => ({
					level: slot.level,
					max: Math.min(9, slot.max),
					spent: Math.max(0, Math.min(slot.max, slot.spent)),
				}));
		}
		if (patch.items) {
			companion.items = patch.items.slice(0, MAX_LIST).map((item) => ({
				itemId: item.itemId || undefined,
				title: item.title.trim().slice(0, 255) || 'Предмет',
				count: Math.max(1, Math.min(9999, item.count)),
			}));
		}
		if (patch.notes != null) companion.notes = patch.notes.slice(0, 5000);
		return companion.save();
	}

	/** спутник в идущем бою: ПЗ, КБ, имя и состояния — как у спутника; новый владелец — в сцену при обновлении */
	private async syncEncounter(campaign: Campaign, companion: CampaignCompanion) {
		const encounter = await Encounter.findOne({
			where: {campaignId: campaign.id, status: In(['initiative', 'active'])},
		});
		if (!encounter?.combatants.some((combatant) => combatant.companionId === companion.id)) return;
		await serialized(encounter.id, async () => {
			const fresh = await Encounter.findOne({where: {id: encounter.id}});
			const combatant = fresh?.combatants.find((candidate) => candidate.companionId === companion.id);
			if (!fresh || !combatant) return;
			Object.assign(combatant, {
				name: companion.name,
				ownerSheetId: companion.ownerSheetId,
				hp: companion.hp,
				hpMax: companion.hpMax,
				ac: companion.ac ?? combatant.ac,
				conditions: companion.conditions || [],
			});
			await dropCompanionAtZero(fresh, campaign, combatant);
			await settleTimers(fresh, campaign);
			fresh.version += 1;
			await fresh.save();
			await notifyEncounter(campaign, fresh.id);
		});
	}

	/** компания и права: мастер или игрок, чей персонаж в компании */
	private async access(campaignId: string, userId: string, masterOnly = false) {
		const campaign = await Campaign.findOne({where: {id: campaignId}});
		if (!campaign) throw new GraphQLError('Компания не найдена');
		if (campaign.masterId === userId) return campaign;
		if (masterOnly) throw new GraphQLError('Это может только мастер');
		const member = await CharacterSheet.findOne({where: {campaignId, userId}, select: {id: true}});
		if (!member) throw new GraphQLError('Вы не в этой компании');
		return campaign;
	}
}

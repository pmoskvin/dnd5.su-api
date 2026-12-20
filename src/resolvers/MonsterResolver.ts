import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Monster} from '../entity/monster/Monster';
import {stemLikeTerms} from '../search/text';
import {MonsterTrait} from '../entity/monster/MonsterTrait';
import {MonsterGroup} from '../entity/monster/MonsterGroup';
import {MonsterGroupInput} from '../inputs/MonsterGroupInput';
import {Item} from '../entity/item/Item';
import {Language} from '../entity/Language';
import {MonsterInput} from '../inputs/MonsterInput';
import {MonsterDescriptionInput} from '../inputs/MonsterDescriptionInput';
import onlyUnique from '../lib/onlyUnique';
import {Spell} from '../entity/spell/Spell';
import {MonsterFilterInput} from '../inputs/MonsterFilterInput';
import {LegacyMonster} from '../entity/monster/LegacyMonster';
import {LegacyMonsterTrait} from '../entity/monster/LegacyMonsterTrait';
import {LegacyMonsterDescription} from '../entity/monster/LegacyMonsterDescription';
import {MonsterBase} from '../entity/monster/MonsterBase';
import {MonsterTraitBase} from '../entity/monster/MonsterTraitBase';
import {TraitType} from '../enums';
import {WikiArticle} from '../entity/WikiArticle';
import {AppDataSource} from '../data-source';
import {findRuleExcerpts} from '../lib/rule-excerpts';
import {Image} from '../entity/image/Image';
import {In} from 'typeorm';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

const IMAGE_TAG = /\[img\s[^\]]*\]/g;
const attributeOf = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1];

@Resolver(() => Monster)
@Service()
export class MonsterResolver {
	@Query((returns) => [Monster])
	async monsters(
		@Arg('filters', () => MonsterFilterInput, {nullable: true}) filters?: MonsterFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = Monster.createQueryBuilder('monster')
			.select([
				'monster.id',
				'monster.updatedAt',
				'monster.title',
				'monster.originalTitle',
				'monster.alternativeTitles',
				'monster.legacyTitles',
				'monster.cr',
				'monster.size',
				'monster.types',
				'monster.subType',
				'monster.swarmSize',
				'monster.alignment',
				'monster.speed',
				'monsterGroup.id',
				'monsterGroup.environment',
			])
			.leftJoinAndMapOne('monster.group', MonsterGroup, 'monsterGroup', 'monsterGroup.id = monster.groupId')
			.orderBy('monster.title', 'ASC');

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `monster.source LIKE :source${index}`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, `%${source}%`])),
			);
		}

		if (filters?.types?.length) {
			query.andWhere(
				`(${filters.types.map((_, index) => `FIND_IN_SET(:type${index}, REPLACE(monster.types, ' ', ''))`).join(' OR ')})`,
				Object.fromEntries(filters.types.map((type, index) => [`type${index}`, type])),
			);
		}

		if (filters?.crs?.length) {
			query.andWhere('monster.cr IN (:...crs)', {crs: filters.crs});
		}

		if (filters?.environments?.length) {
			query.andWhere(
				`(${filters.environments
					.map(
						(_, index) =>
							`JSON_SEARCH(monsterGroup.environment, 'one', :env${index}) IS NOT NULL OR JSON_SEARCH(monsterGroup.environment, 'one', :envSub${index}) IS NOT NULL`,
					)
					.join(' OR ')})`,
				Object.fromEntries(
					filters.environments.flatMap((environment, index) => [
						[`env${index}`, environment],
						[`envSub${index}`, `${environment}, %`],
					]),
				),
			);
		}

		return sliceWindow(await query.getMany(), window);
	}

	@Query((returns) => [Monster])
	@Authorized('admin')
	async findMonsters(@Arg('text') text: string) {
		let qb = Monster.createQueryBuilder('monster').orderBy('monster.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`monster.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	featuresSort(f1: MonsterTraitBase, f2: MonsterTraitBase) {
		return f1.title.localeCompare(f2.title, 'ru');
	}

	async traitsOf(monster: MonsterBase, type: TraitType, orderByTitle = true): Promise<MonsterTraitBase[]> {
		if (monster instanceof LegacyMonster)
			return this.withSpellTitles(
				await LegacyMonsterTrait.createQueryBuilder('trait')
					.where('trait.monsterId = :id', {id: monster.id})
					.andWhere('trait.type = :type', {type})
					.orderBy('trait.order')
					.getMany(),
			);

		const query = MonsterTrait.createQueryBuilder('trait')
			.where('trait.monsterId = :id', {id: monster.id})
			.andWhere('trait.type = :type', {type});
		if (orderByTitle) query.orderBy('trait.title');
		return this.withSpellTitles(await query.getMany());
	}

	async withSpellTitles<T extends MonsterTraitBase>(traits: T[]): Promise<T[]> {
		const spellIds = traits
			.filter((trait) => trait.availSpells)
			.map((trait) => trait.availSpells.map((spellLine) => spellLine.spells.map((spell) => spell.id)))
			.flat(5)
			.filter(Boolean)
			.filter(onlyUnique);

		if (spellIds.length > 0) {
			const spells = await Spell.createQueryBuilder('spell')
				.select(['spell.id', 'spell.title', 'spell.updatedAt'])
				.where('spell.id IN (:...ids)', {ids: spellIds})
				.getMany();

			traits.forEach((trait) => {
				trait.availSpells?.forEach((spellLine) => {
					spellLine.spells.forEach((spell) => {
						spell.title = spells.find((s) => s.id === spell.id)?.title;
					});
				});
			});
		}
		return traits;
	}

	@FieldResolver(() => WikiArticle, {
		nullable: true,
		description: 'Статья «Истории мира» о герое, чей это блок параметров',
	})
	async wikiArticle(@Root() monster: MonsterBase) {
		const id = (monster as Monster).wikiArticleId;
		if (!id) return null;
		return WikiArticle.findOne({where: {id}, select: ['id', 'title', 'originalTitle', 'description']});
	}

	@FieldResolver(() => String, {
		nullable: true,
		description:
			'У старого блока параметров — чудовище, на чьей странице он открывается вариантом (/monsters/:id/:variantId)',
	})
	async baseMonsterId(@Root() monster: MonsterBase): Promise<string | null> {
		if (!(monster instanceof LegacyMonster)) return null;
		const [link] = await AppDataSource.query(
			'SELECT monsterId FROM monster_legacy_monster WHERE legacyMonsterId = ? ORDER BY monsterId LIMIT 1',
			[monster.id],
		);
		return link?.monsterId ?? null;
	}

	@FieldResolver(() => [Image], {
		nullable: true,
		description:
			'Картинки галереи; у героя (wikiArticleId) — картинки его статьи «Истории мира»: карточка и иллюстрации из текста',
	})
	async images(@Root() monster: MonsterBase): Promise<Image[] | null> {
		const id = (monster as Monster).wikiArticleId;
		if (!id) return (monster as Monster).images ?? null;
		const article = await WikiArticle.findOne({where: {id}, select: ['id', 'description', 'infobox', 'updatedAt']});
		if (!article) return [];

		const card = (
			article.infobox as {
				image?: {path?: string; width?: number; height?: number; caption?: string; author?: string};
			} | null
		)?.image;
		const found = [
			...(card?.path
				? [
						{
							path: card.path,
							width: card.width,
							height: card.height,
							caption: card.caption,
							author: card.author,
						},
					]
				: []),
			...((article.description || '').match(IMAGE_TAG) || [])
				.filter((tag) => attributeOf(tag, 'gallery') !== 'false')
				.map((tag) => ({
					path: attributeOf(tag, 'src') || '',
					width: Number(attributeOf(tag, 'width')) || undefined,
					height: Number(attributeOf(tag, 'height')) || undefined,
					caption: attributeOf(tag, 'caption'),
					author: attributeOf(tag, 'author'),
				})),
		].filter((image, index, all) => image.path && all.findIndex((other) => other.path === image.path) === index);
		if (!found.length) return [];

		const stored = await Image.find({where: {path: In(found.map((image) => image.path))}});
		return found.map((image) => {
			const row = stored.find((item) => item.path === image.path);
			return Object.assign(new Image(), {
				id: row?.id ?? image.path,
				path: image.path,
				width: image.width ?? row?.width,
				height: image.height ?? row?.height,
				description: image.caption ?? row?.description ?? null,
				credits: image.author ?? row?.credits ?? null,
				updatedAt: row?.updatedAt ?? article.updatedAt,
			});
		});
	}

	@FieldResolver((returns) => [MonsterTrait])
	async actions(@Root() monster: MonsterBase) {
		const actions = await this.traitsOf(monster, TraitType.Action, false);

		if (monster instanceof LegacyMonster) return actions;

		return [
			...actions.filter((a) => a.actionType === 'Multiattack'),
			...actions.filter((a) => a.actionType === 'FirstAttack'),
			...actions.filter((a) => a.actionType === 'Attack').sort(this.featuresSort),
			...actions.filter((a) => a.actionType === 'Save').sort(this.featuresSort),
			...actions.filter((a) => a.actionType === 'Other').sort(this.featuresSort),
			...actions.filter((a) => a.actionType === 'Spellcasting'),
		];
	}

	@FieldResolver((returns) => [MonsterTrait])
	async features(@Root() monster: MonsterBase) {
		return this.traitsOf(monster, TraitType.Feature);
	}

	@FieldResolver((returns) => [MonsterTrait])
	async reactions(@Root() monster: MonsterBase) {
		return this.traitsOf(monster, TraitType.Reaction);
	}

	@FieldResolver((returns) => [MonsterTrait])
	async bonusActions(@Root() monster: MonsterBase) {
		return this.traitsOf(monster, TraitType.BonusAction);
	}

	@FieldResolver((returns) => [MonsterTrait])
	async legendaryActions(@Root() monster: MonsterBase) {
		return this.traitsOf(monster, TraitType.LegendaryAction);
	}

	@FieldResolver((returns) => [MonsterTrait])
	async lairTraits(@Root() monster: Monster | LegacyMonster) {
		if (!monster.monsterLair) return [];
		const legacy = monster instanceof LegacyMonster;
		const query = AppDataSource.getRepository<MonsterTraitBase>(legacy ? LegacyMonsterTrait : MonsterTrait)
			.createQueryBuilder('trait')
			.where('trait.monsterLairId = :id', {id: monster.monsterLair.id})
			.andWhere('trait.type = :type', {type: TraitType.Lair})
			.orderBy(legacy ? 'trait.order' : 'trait.title');
		return query.getMany();
	}

	@FieldResolver((returns) => [LegacyMonsterDescription], {nullable: true})
	async legacyDescriptions(@Root() monster: MonsterBase) {
		if (!monster.legacyDescriptionId) return null;

		return LegacyMonsterDescription.query(
			`WITH RECURSIVE chain (id, title, description, parentId, updatedAt, level) AS (
				SELECT id, title, description, parentId, updatedAt, 1 FROM legacy_monster_description WHERE id = ?
				UNION ALL
				SELECT node.id, node.title, node.description, node.parentId, node.updatedAt, chain.level + 1
				FROM legacy_monster_description node
				JOIN chain ON node.id = chain.parentId
			)
			SELECT id, title, description, parentId, updatedAt FROM chain ORDER BY level DESC`,
			[monster.legacyDescriptionId],
		);
	}

	@FieldResolver((returns) => [Monster], {nullable: true})
	async legacyMonsters(@Root() monster: MonsterBase) {
		if (!(monster instanceof Monster)) return null;
		return LegacyMonster.createQueryBuilder('legacy')
			.select([
				'legacy.id',
				'legacy.title',
				'legacy.source',
				'legacy.originalTitle',
				'legacy.updatedAt',
				'legacy.size',
				'legacy.types',
				'legacy.subType',
				'legacy.swarmSize',
				'legacy.alignment',
			])
			.innerJoin('monster_legacy_monster', 'link', 'link.legacyMonsterId = legacy.id')
			.where('link.monsterId = :id', {id: monster.id})
			.orderBy('legacy.title')
			.getMany();
	}

	applyLanguage(language: any, languages: Language[]) {
		const current = languages.find((l) => l.originalTitle === language.name);
		const parts = language.parts?.map((p) => {
			const partLang = languages.find((l) => l.originalTitle === p);
			return {id: p, title: partLang?.title?.toLowerCase() || p};
		});

		return {
			...language,
			language: {
				id: language.name,
				title: current?.title?.toLowerCase() || language.name,
			},
			name: undefined,
			parts,
		};
	}

	objectValueToArray(obj: Record<string, any>) {
		const arr = [];
		if (!obj) return null;
		for (const key in obj) {
			arr.push({type: key, value: obj[key]});
		}
		return arr;
	}

	arrayValueToObject(arr: Array<{type: string; value: any}>) {
		const result: Record<string, any> = {};
		if (!arr) return null;
		for (const item of arr) {
			result[item.type] = item.value;
		}
		return result;
	}

	@Query(() => Monster)
	async monster(@Arg('id') id: string) {
		const monster = id.startsWith('legacy-')
			? await LegacyMonster.createQueryBuilder('monster')
					.leftJoinAndSelect('monster.monsterLair', 'monsterLair')
					.where('monster.id = :id', {id})
					.getOne()
			: await Monster.createQueryBuilder('monster')
					.leftJoinAndSelect('monster.monsterLair', 'monsterLair')
					.leftJoinAndSelect('monster.imageLinks', 'imageLinks')
					.leftJoinAndSelect('imageLinks.image', 'image')
					.leftJoinAndSelect('monster.token', 'token')
					.addOrderBy('imageLinks.sortOrder', 'ASC')
					.where('monster.id = :id', {id})
					.getOne();

		if (!monster) return null;

		if (monster.saves) monster.saves = this.objectValueToArray(monster.saves);
		if (monster.skills) monster.skills = this.objectValueToArray(monster.skills);

		monster.ruleExcerpts = await findRuleExcerpts((monster.types || []).map((type) => ({ruleId: type})));

		if (monster.languages || monster.understandLanguages) {
			const languages = await Language.createQueryBuilder('language')
				.select(['language.originalTitle', 'language.title', 'language.updatedAt'])
				.getMany();

			if (monster.languages)
				monster.languages = monster.languages.map((language) => this.applyLanguage(language, languages));
			if (monster.understandLanguages?.langs) {
				monster.understandLanguages.langs = monster.understandLanguages.langs.map((language) =>
					this.applyLanguage(language, languages),
				);
			}
		}

		if (monster.gear) {
			const ids = monster.gear.map((g) => g.id);
			monster.gear = await Item.createQueryBuilder('item')
				.select(['item.id', 'item.title', 'item.updatedAt'])
				.where('item.id IN (:...ids)', {ids})
				.getMany();
		}

		if (monster instanceof LegacyMonster) return monster;

		if (monster.groupId) {
			/*const groups = await MonsterGroup.query(
				`
					with recursive parent_groups (id, title, description, originalTitle, parent_id, level) AS (
						SELECT id, title, description, originalTitle, parentId, 1 level
						FROM monster_group
						WHERE id = ?
						union all
						SELECT t.id, t.title, t.description, t.originalTitle, t.parentId, level + 1
						FROM monster_group t INNER JOIN parent_groups pg
																						ON t.id = pg.parent_id
					)
					SELECT * FROM parent_groups;`,
				[monster.groupId],
			);

			monster.groups = groups.reverse();*/

			monster.group = await MonsterGroup.createQueryBuilder('group')
				.where('group.id = :id', {id: monster.groupId})
				.getOne();
		}

		// TODO: Добавить признак, что это скакун
		monster.mount = await Item.findOne({where: {id: monster.id}});

		return monster;
	}

	@Mutation((returns) => Monster)
	async updateMonster(@Arg('id') id: string, @Arg('monster') monsterInput: MonsterInput) {
		let monster = await Monster.createQueryBuilder('monster').where('monster.id = :id', {id}).getOne();
		Object.assign(monster, monsterInput);
		monster.saves = this.arrayValueToObject(monster.saves);
		monster.skills = this.arrayValueToObject(monster.skills);
		monster.id = id;

		if (monster.languages) {
			monster.languages = monster.languages.map((l) => ({
				...l,
				language: undefined,
				name: l.language.id,
				parts: l.parts?.map((p) => p.id),
			}));
		}

		if (monster.understandLanguages?.langs) {
			monster.understandLanguages.langs = monster.understandLanguages.langs.map((l) => ({
				...l,
				language: undefined,
				name: l.language.id,
				parts: l.parts?.map((p) => p.id),
			}));
		}

		await monster.save();

		return this.monster(id);
	}

	@Mutation((returns) => MonsterGroup, {nullable: true})
	async updateMonsterGroup(@Arg('id') id: string, @Arg('group') groupInput: MonsterGroupInput) {
		const group = await MonsterGroup.createQueryBuilder('group').where('group.id = :id', {id}).getOne();
		if (!group) return null;

		const {title, originalTitle, about, originalAbout, description, originalDescription, environment, treasure} =
			groupInput;
		Object.assign(group, {
			title: title ?? group.title,
			originalTitle: originalTitle ?? group.originalTitle,
			about: about || null,
			originalAbout: originalAbout || null,
			description: description || null,
			originalDescription: originalDescription || null,
			environment: environment?.length ? environment : null,
			treasure: treasure?.length ? treasure : null,
		});
		await group.save();

		return group;
	}

	@Mutation((returns) => Monster, {nullable: true})
	async updateMonsterDescription(@Arg('id') id: string, @Arg('monster') monsterInput: MonsterDescriptionInput) {
		const monster = await Monster.createQueryBuilder('monster').where('monster.id = :id', {id}).getOne();
		if (!monster) return null;

		monster.description = monsterInput.description ?? null;
		await monster.save();

		return this.monster(id);
	}
}

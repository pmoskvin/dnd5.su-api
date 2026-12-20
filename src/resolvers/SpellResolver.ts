import {Arg, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Spell} from '../entity/spell/Spell';
import {stemLikeTerms} from '../search/text';
import {LegacySpell} from '../entity/spell/LegacySpell';
import {SpellInput} from '../inputs/SpellInput';
import {Feature} from '../entity/feature/Feature';
import {DamageType} from '../enums';
import {SpellFilterInput} from '../inputs/SpellFilterInput';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

const castingTimes: Record<string, {value: number; unit: string}> = {
	action: {value: 1, unit: 'action'},
	bonus: {value: 1, unit: 'bonus'},
	reaction: {value: 1, unit: 'reaction'},
	'1m': {value: 1, unit: 'minute'},
	'10m': {value: 10, unit: 'minute'},
	'1h': {value: 1, unit: 'hour'},
	'8h': {value: 8, unit: 'hour'},
	'12h': {value: 12, unit: 'hour'},
	'24h': {value: 24, unit: 'hour'},
};

@Resolver(() => Spell)
@Service()
export class SpellResolver {
	@Query((returns) => [Spell])
	async spells(
		@Arg('filters', () => SpellFilterInput, {nullable: true}) filters?: SpellFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = Spell.createQueryBuilder('spell')
			.addOrderBy('spell.level', 'ASC')
			.addOrderBy('spell.title', 'ASC');

		if (filters?.classes?.length) {
			query
				.leftJoinAndSelect('spell.classes', 'classes')
				.andWhere('classes.id IN (:...classes)', {classes: filters.classes});
		}

		if (filters?.levels?.length) {
			query.andWhere('spell.level IN (:...levels)', {levels: filters.levels});
		}

		if (filters?.schools?.length) {
			query.andWhere('spell.school IN (:...schools)', {schools: filters.schools});
		}

		if (filters?.ritual) {
			query.andWhere('spell.ritual = :ritual', {ritual: filters.ritual});
		}

		if (filters?.concentration) {
			query.andWhere(
				'JSON_CONTAINS( JSON_EXTRACT(spell.duration, "$[*].concentration"), CAST(TRUE as json), "$")',
			);
		}

		if (filters?.components?.length) {
			if (filters.components.includes('m')) {
				query.andWhere('JSON_EXTRACT(spell.components, "$.m") is not null');
			}
			if (filters.components.includes('s')) {
				query.andWhere('JSON_CONTAINS(spell.components, CAST(TRUE as json), "$.s")');
			}
			if (filters.components.includes('v')) {
				query.andWhere('JSON_CONTAINS(spell.components, CAST(TRUE as json), "$.v")');
			}
		}

		if (filters?.damageTypes?.length) {
			const conditions = filters.damageTypes
				.filter((type): type is DamageType => type !== null)
				.map((type) => `JSON_CONTAINS(spell.damage, CAST('["${type}"]' as json))`);
			if (filters.damageTypes.includes(null)) conditions.push('spell.damage IS NULL');
			query.andWhere(`(${conditions.join(' OR ')})`);
		}

		const times = filters?.times?.map((time) => castingTimes[time]).filter(Boolean);
		if (times?.length) {
			query.andWhere(
				`(${times
					.map(
						({value, unit}) =>
							`JSON_CONTAINS(spell.time, CAST('{"number": ${value}, "unit": "${unit}"}' as json))`,
					)
					.join(' OR ')})`,
			);
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `spell.source LIKE :source${index}`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, `%${source}%`])),
			);
		}

		return sliceWindow(await query.getMany(), window);
	}

	@Query((returns) => [Spell])
	async spellsWithClasses() {
		const query = Spell.createQueryBuilder('spell')
			.leftJoinAndSelect('spell.classes', 'class')
			.select([
				'spell.id',
				'spell.title',
				'spell.level',
				'spell.school',
				'spell.time',
				'spell.ritual',
				'spell.duration',
				'spell.range',
				'spell.components',
				'spell.attackType',
				'spell.damage',
				'spell.savingThrow',
				'spell.props',
				'spell.choose',
				'spell.updatedAt',
				'class.id',
				'class.title',
				'class.updatedAt',
			])
			.addOrderBy('spell.level', 'ASC')
			.addOrderBy('spell.title', 'ASC');

		return query.getMany();
	}

	@Query((returns) => [Spell])
	async findSpells(@Arg('text') text: string) {
		let qb = Spell.createQueryBuilder('spell').addOrderBy('spell.level', 'ASC').addOrderBy('spell.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`spell.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@Query(() => Spell)
	async spell(@Arg('id') id: string) {
		if (id.startsWith('legacy-')) return LegacySpell.findOne({where: {id}});

		const spell = await Spell.createQueryBuilder('spell')
			.leftJoinAndSelect('spell.classes', 'class')
			.leftJoinAndSelect('spell.feats', 'feat')
			.leftJoinAndSelect('spell.features', 'feature')
			.leftJoinAndSelect('spell.subClasses', 'subClass')
			.leftJoinAndSelect('spell.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.addOrderBy('class.title', 'ASC')
			.addOrderBy('feat.title', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.addOrderBy('subClass.title', 'ASC')
			.where('spell.id = :id', {id})
			.getOne();

		const featuresIds = spell.features.map((feature) => feature.id);

		if (featuresIds && featuresIds.length) {
			spell.features = await Feature.createQueryBuilder('feature')
				.leftJoinAndSelect('feature.subClass', 'subClass')
				//.leftJoinAndSelect('feature.subRace', 'subRace')
				.addOrderBy('feature.title')
				.where('feature.id IN (:featuresIds)', {featuresIds})
				.getMany();
		}

		return spell;
	}

	@FieldResolver((returns) => Spell, {nullable: true})
	async legacySpell(@Root() spell: Spell) {
		if (!spell.legacySpellId) return null;
		return LegacySpell.findOne({where: {id: spell.legacySpellId}});
	}

	@Mutation((returns) => Spell)
	async createSpell(@Arg('spell') spellInput: SpellInput) {
		const spell = Spell.create(spellInput as any);
		const {id} = await spell.save();

		return Spell.createQueryBuilder('spell')
			.leftJoinAndSelect('spell.classes', 'class')
			.addOrderBy('class.title', 'ASC')
			.where('spell.id = :id', {id})
			.getOne();
	}

	@Mutation((returns) => Spell)
	async updateSpell(@Arg('id') id: string, @Arg('spell') spellInput: SpellInput) {
		let spell = await Spell.createQueryBuilder('spell').where('spell.id = :id', {id}).getOne();
		Object.assign(spell, spellInput);
		spell.id = id;
		await spell.save();

		return Spell.createQueryBuilder('spell')
			.leftJoinAndSelect('spell.classes', 'class')
			.addOrderBy('class.title', 'ASC')
			.where('spell.id = :id', {id})
			.getOne();
	}
}

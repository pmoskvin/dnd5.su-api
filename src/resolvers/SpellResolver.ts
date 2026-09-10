import {Arg, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Spell} from '../entity/spell/Spell';
import {SpellInput} from '../inputs/SpellInput';
import {Feature} from '../entity/feature/Feature';
import {Any} from '../Any';
import {DamageType, SourceBook, SpellSchool} from '../enums';

type FilterValues = {
	classes?: string[];
	levels?: string[];
	schools?: SpellSchool[];
	ritual?: boolean;
	concentration?: boolean;
	components?: ['v', 's', 'm'];
	damageTypes?: DamageType[];
	times?: string[];
	sources?: SourceBook[];
};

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
	async spells(@Arg('filters', () => Any, {nullable: true}) filters?: FilterValues) {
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
			query.andWhere('spell.school IN (:...schools)', {schools: filters.schools.map((s) => SpellSchool[s])});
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
			const hasNull = filters.damageTypes.includes(null);
			query.andWhere(
				`(${filters.damageTypes
					.map((t) => `JSON_CONTAINS(spell.damage, CAST(\'["${DamageType[t]}"]\' as json))`)
					.join(' OR ')}${hasNull ? ' OR spell.damage IS NULL' : ''})`,
			);
		}

		if (filters?.times?.length) {
			query.andWhere(
				`(${filters.times
					.map((t) => {
						const {value, unit} = castingTimes[t];
						return `JSON_CONTAINS(spell.time, CAST(\'{"number": ${value}, "unit": "${unit}"}\' as json))`;
					})
					.join(' OR ')})`,
			);
		}

		if (filters?.sources?.length) {
			query.andWhere(`(${filters.sources.map((s) => `spell.source LIKE '%${s}%'`).join(' OR ')})`);
		}

		return query.getMany();
	}



	@Query((returns) => [Spell])
	async spellsWithClasses() {
		const query = Spell.createQueryBuilder('spell')
			.leftJoinAndSelect('spell.classes', 'class')
			.select(['spell.id', 'spell.title', 'spell.level', 'spell.updatedAt', 'class.id', 'class.title', 'class.updatedAt'])
			.addOrderBy('spell.level', 'ASC')
			.addOrderBy('spell.title', 'ASC');

		return query.getMany();
	}

	@Query((returns) => [Spell])
	async findSpells(@Arg('text') text: string) {
		return Spell.createQueryBuilder('spell')
			.addOrderBy('spell.level', 'ASC')
			.addOrderBy('spell.title', 'ASC')
			.where('spell.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
	}

	@Query(() => Spell)
	async spell(@Arg('id') id: string) {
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

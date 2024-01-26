import {Arg, InputType, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Spell} from '../entity/Spell';
import {SpellInput} from '../inputs/SpellInput';
import {ClassFeature} from '../entity/ClassFeature';
import {Any} from '../Any';
import {DamageType, School} from '../enums';

type FilterValues = {
	classes: string[];
	levels: string[];
	schools: School[];
	isRitual: boolean;
	needConcentration: boolean;
	components: ['verbal', 'somatic', 'material'];
	damageTypes: DamageType[];
	castingTimes: string[];
};

const castingTimes: Record<string, string> = {
	A: '1 действие%',
	BA: '%бонусное действие%',
	R: '1 ответное действие%',
	'1m': '%1 мин%',
	'10m': '%10 мин%',
	'1h': '%1 час%',
	'8h': '%8 час%',
	'12h': '%12 час%',
	'24h': '%24 час%',
};

@Resolver(() => Spell)
@Service()
export class SpellResolver {
	@Query((returns) => [Spell])
	async spells(@Arg('filters', () => Any, {nullable: true}) filters?: FilterValues) {
		const query = Spell.createQueryBuilder('spell')
			.addOrderBy('spell.level', 'ASC')
			.addOrderBy('spell.title', 'ASC');

		if (filters.classes.length) {
			query
				.leftJoinAndSelect('spell.classes', 'classes')
				.andWhere('classes.id IN (:...classes)', {classes: filters.classes});
		}

		if (filters.levels.length) {
			query.andWhere('spell.level IN (:...levels)', {levels: filters.levels});
		}

		if (filters.schools.length) {
			query.andWhere('spell.school IN (:...schools)', {schools: filters.schools});
		}

		if (filters.isRitual) {
			query.andWhere('spell.isRitual = :isRitual', {isRitual: filters.isRitual});
		}

		if (filters.needConcentration) {
			query.andWhere('spell.needConcentration = :needConcentration', {
				needConcentration: filters.needConcentration,
			});
		}

		if (filters.components.length) {
			if (filters.components.includes('material')) {
				query.andWhere('spell.materialComponent is not null or spell.materialComponent = ""');
			}
			if (filters.components.includes('somatic')) {
				query.andWhere('spell.somaticComponent = 1');
			}
			if (filters.components.includes('verbal')) {
				query.andWhere('spell.verbalComponent = 1');
			}
		}

		if (filters.damageTypes.length) {
			const hasNull = filters.damageTypes.includes(null);
			query.andWhere(`(spell.damageType IN (:...damageTypes)${hasNull ? ' OR spell.damageType IS NULL' : ''})`, {
				damageTypes: filters.damageTypes,
			});
		}

		if (filters.castingTimes.length) {
			const likes = [];
			const params = {};
			filters.castingTimes.forEach((castingTime, i) => {
				likes.push(`spell.castingTime LIKE :castingTime${i}`);
				params[`castingTime${i}`] = castingTimes[castingTime];
			});
			query.andWhere(`(${likes.join(' OR ')})`, params);
		}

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
			.leftJoinAndSelect('spell.races', 'race')
			.leftJoinAndSelect('spell.subClasses', 'subClass')
			.leftJoinAndSelect('spell.subRaces', 'subRace')
			.addOrderBy('class.title', 'ASC')
			.addOrderBy('feat.title', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.addOrderBy('race.title', 'ASC')
			.addOrderBy('subClass.title', 'ASC')
			.addOrderBy('subRace.title', 'ASC')
			.where('spell.id = :id', {id})
			.getOne();

		const featuresIds = spell.features.map((feature) => feature.id);

		if (featuresIds && featuresIds.length) {
			spell.features = await ClassFeature.createQueryBuilder('feature')
				.leftJoinAndSelect('feature.subClass', 'subClass')
				.leftJoinAndSelect('feature.subRace', 'subRace')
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

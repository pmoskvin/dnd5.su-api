import {Class} from '../entity/class/Class';
import {Arg, Args, Authorized, FieldResolver, Int, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {stemLikeTerms} from '../search/text';
import {ClassInput} from '../inputs/ClassInput';
import {Feature} from '../entity/feature/Feature';
import {SubClass} from '../entity/class/SubClass';
import {Spell} from '../entity/spell/Spell';
import {In} from 'typeorm';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

@Resolver(() => Class)
@Service()
export class ClassResolver {
	@Query((returns) => [Class])
	async classes(
		@Arg('ids', () => [String], {nullable: true}) ids?: string[],
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = Class.createQueryBuilder('class').orderBy('class.title', 'ASC').addOrderBy('class.id', 'ASC');
		if (ids) {
			query.andWhere('class.id IN (:...ids)', {ids});
		}
		return sliceWindow(await query.getMany(), window);
	}

	@FieldResolver(() => SubClass)
	async subClasses(@Root() heroClass: Class, @Arg('classIds', () => [String], {nullable: true}) classIds: string[]) {
		if (classIds) {
			return await SubClass.find({where: {classId: In(classIds)}, order: {order: 'ASC'}});
		}

		return SubClass.createQueryBuilder('subClass')
			.addOrderBy('subClass.order', 'ASC')
			.addOrderBy('subClass.title', 'ASC')
			.where('subClass.classId = :id', {id: heroClass.id})
			.getMany();
	}

	@Query((returns) => [Class])
	@Authorized('admin')
	async findClasses(@Arg('text') text: string) {
		let qb = Class.createQueryBuilder('class').orderBy('class.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`class.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@FieldResolver((returns) => [Feature])
	async features(@Root() heroClass: Class) {
		const query = Feature.createQueryBuilder('feature')
			.addOrderBy('feature.levels + 0', 'ASC')
			.addOrderBy('feature.order', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.where('feature.classId = :id', {id: heroClass.id});
		/*if ('level' in heroClass && heroClass.levels != null) {
			query.andWhere(
				`JSON_CONTAINS(CAST(CONCAT('[', feature.levels, ']') as json), CAST(${heroClass.levels} as json), '$')`,
			);
		}*/
		return query.getMany();
	}

	@FieldResolver((returns) => [SubClass])
	async spells(@Root() heroClass: Class) {
		return Spell.find({where: {classes: {id: heroClass.id}}, order: {title: 'ASC'}});
	}

	@Query(() => Class)
	async class(@Arg('id') id: string, @Arg('level', () => Int, {nullable: true}) level: number) {
		return {
			...(await Class.createQueryBuilder('class')
				.leftJoinAndSelect('class.imageLinks', 'imageLinks')
				.leftJoinAndSelect('imageLinks.image', 'image')
				.addOrderBy('imageLinks.sortOrder', 'ASC')
				.addOrderBy('class.title', 'ASC')
				.where('class.id = :id', {id})
				.getOne()),
			level: level ?? undefined,
		};
	}

	@Mutation((returns) => Class)
	async createClass(@Arg('class') classInput: ClassInput) {
		const heroClass = Class.create(classInput as any);
		const {id} = await heroClass.save();

		return Class.createQueryBuilder('class')
			.leftJoinAndSelect('class.subClasses', 'subClass')
			.leftJoinAndSelect('class.features', 'feature')
			.leftJoinAndSelect('subClass.features', 'subClassFeature')
			.addOrderBy('class.title', 'ASC')
			.addOrderBy('subClass.title', 'ASC')
			.addOrderBy('feature.levels + 0', 'ASC')
			.addOrderBy('feature.order', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.addOrderBy('subClassFeature.levels + 0', 'ASC')
			.addOrderBy('subClassFeature.order', 'ASC')
			.addOrderBy('subClassFeature.title', 'ASC')
			.where('class.id = :id', {id})
			.getOne();
	}

	@Mutation((returns) => Class)
	async updateClass(@Arg('id') id: string, @Arg('class') classInput: ClassInput) {
		//await Class.update({ id }, classInput);
		let heroClass = await Class.createQueryBuilder('class').where('class.id = :id', {id}).getOne();
		Object.assign(heroClass, classInput);
		heroClass.id = id;
		await heroClass.save();

		return Class.createQueryBuilder('class')
			.leftJoinAndSelect('class.subClasses', 'subClass')
			.leftJoinAndSelect('class.features', 'feature')
			.leftJoinAndSelect('subClass.features', 'subClassFeature')
			.addOrderBy('class.title', 'ASC')
			.addOrderBy('subClass.title', 'ASC')
			.addOrderBy('feature.levels + 0', 'ASC')
			.addOrderBy('feature.order', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.addOrderBy('subClassFeature.levels + 0', 'ASC')
			.addOrderBy('subClassFeature.order', 'ASC')
			.addOrderBy('subClassFeature.title', 'ASC')
			.where('class.id = :id', {id})
			.getOne();
	}
}

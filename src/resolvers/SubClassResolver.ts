import {Arg, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {SubClass} from '../entity/class/SubClass';
import {SubClassInput} from '../inputs/SubClassInput';
import {Class} from '../entity/class/Class';
import {Feature} from '../entity/feature/Feature';

@Resolver(() => SubClass)
@Service()
export class SubClassResolver {
	@Query(() => SubClass)
	async subClass(@Arg('id') id: string) {
		const subClass = await SubClass.createQueryBuilder('subClass')
			.leftJoinAndSelect('subClass.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.where('subClass.id = :id', {id})
			.getOne();
		const heroClass = await Class.findOne({where: {id: subClass?.classId}});
		subClass.classTitle = heroClass.title;
		return subClass;
	}

	@FieldResolver((returns) => [Feature])
	async features(@Root() subClass: SubClass) {
		const query = Feature.createQueryBuilder('feature')
			.addOrderBy('feature.levels + 0', 'ASC')
			.addOrderBy('feature.order', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.where('feature.subClassId = :id', {id: subClass.id});
		/*if ('level' in heroClass && heroClass.levels != null) {
			query.andWhere(
				`JSON_CONTAINS(CAST(CONCAT('[', feature.levels, ']') as json), CAST(${heroClass.levels} as json), '$')`,
			);
		}*/
		return query.getMany();
	}

	@Mutation((returns) => SubClass)
	async updateSubClass(@Arg('id') id: string, @Arg('subClass') subClassInput: SubClassInput) {
		//await Class.update({ id }, classInput);
		let subClass = await SubClass.createQueryBuilder('subClass').where('subClass.id = :id', {id}).getOne();
		Object.assign(subClass, subClassInput);
		subClass.id = id;
		await subClass.save();

		return SubClass.createQueryBuilder('subClass')
			.leftJoinAndSelect('subClass.features', 'feature')
			.addOrderBy('subClass.title', 'ASC')
			.addOrderBy('feature.levels + 0', 'ASC')
			.addOrderBy('feature.order', 'ASC')
			.addOrderBy('feature.title', 'ASC')
			.where('subClass.id = :id', {id})
			.getOne();
	}
}

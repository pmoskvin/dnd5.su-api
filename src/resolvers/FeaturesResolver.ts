import {Class} from '../entity/class/Class';
import {Arg, Root, Query, Resolver, Mutation, Authorized} from 'type-graphql';
import {Service} from 'typedi';
import {stemLikeTerms} from '../search/text';
import {ClassInput} from '../inputs/ClassInput';
import {Feature} from '../entity/feature/Feature';
import {SubClass} from '../entity/class/SubClass';
import {SubClassInput} from '../inputs/SubClassInput';
import {FeatureInput} from '../inputs/FeatureInput';

@Resolver(() => Feature)
@Service()
export class FeaturesResolver {
	@Query((returns) => [Feature])
	async features() {
		return Feature.createQueryBuilder('feature').addOrderBy('feature.title', 'ASC').getMany();
	}

	@Query((returns) => [Feature])
	async featuresByType(@Arg('type') type: string) {
		const features = await Feature.createQueryBuilder('feature')
			.addOrderBy('feature.title', 'ASC')
			.where('feature.type = :type', {type})
			.getMany();
		if (!features.length) return features;
		const parts = await Feature.createQueryBuilder('feature')
			.where('feature.parentId IN (:...ids)', {ids: features.map(({id}) => id)})
			.addOrderBy('feature.order', 'ASC')
			.getMany();
		return [...features, ...parts];
	}

	@Query((returns) => [Feature])
	@Authorized('admin')
	async findFeatures(@Arg('text') text: string) {
		let qb = Feature.createQueryBuilder('feature')
			.addOrderBy('feature.title', 'ASC')
			.leftJoinAndSelect('feature.class', 'class')
			.limit(10);
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`feature.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@Query(() => Feature)
	async feature(@Arg('id') id: string) {
		return Feature.findOne({where: {id}, relations: {subClass: true}});
	}

	@Mutation((returns) => Feature)
	async updateFeature(@Arg('id') id: string, @Arg('feature') featureInput: FeatureInput) {
		let feature = await Feature.createQueryBuilder('feature').where('feature.id = :id', {id}).getOne();
		Object.assign(feature, featureInput);
		feature.id = id;
		await feature.save();

		return Feature.createQueryBuilder('feature').where('feature.id = :id', {id}).getOne();
	}
}

import {Class} from '../entity/Class';
import {Arg, Root, Query, Resolver, Mutation} from 'type-graphql';
import {Service} from 'typedi';
import {ClassInput} from '../inputs/ClassInput';
import {ClassFeature} from '../entity/ClassFeature';
import {SubClass} from '../entity/SubClass';
import {SubClassInput} from '../inputs/SubClassInput';
import {FeatureInput} from '../inputs/FeatureInput';

@Resolver(() => ClassFeature)
@Service()
export class FeaturesResolver {
	@Query((returns) => [ClassFeature])
	async features() {
		return ClassFeature.createQueryBuilder('feature').addOrderBy('feature.title', 'ASC').getMany();
	}

	@Query((returns) => [ClassFeature])
	async findFeatures(@Arg('text') text: string) {
		return ClassFeature.createQueryBuilder('feature')
			.addOrderBy('feature.title', 'ASC')
			.leftJoinAndSelect('feature.class', 'class')
			.where('feature.title LIKE :text', {text: '%' + text + '%'})
			.limit(10)
			.getMany();
	}

	@Query(() => ClassFeature)
	async feature(@Arg('id') id: string) {
		return ClassFeature.findOne({where: {id}});
	}

	@Mutation((returns) => ClassFeature)
	async updateFeature(@Arg('id') id: string, @Arg('feature') featureInput: FeatureInput) {
		let feature = await ClassFeature.createQueryBuilder('feature').where('feature.id = :id', {id}).getOne();
		Object.assign(feature, featureInput);
		feature.id = id;
		await feature.save();

		return ClassFeature.createQueryBuilder('feature').where('feature.id = :id', {id}).getOne();
	}
}

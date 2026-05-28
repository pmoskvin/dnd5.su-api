import {Arg, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Origin} from '../entity/Origin';
import {OriginInput} from '../inputs/OriginInput';

@Resolver(() => Origin)
@Service()
export class OriginResolver {
	@Query((returns) => [Origin])
	async origins() {
		return Origin.createQueryBuilder('origin').orderBy('origin.title', 'ASC').getMany();
	}

	@Query((returns) => [Origin])
	async findOrigins(@Arg('text') text: string) {
		return Origin.createQueryBuilder('origin')
			.orderBy('origin.title', 'ASC')
			.where('origin.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
	}

	@Query(() => Origin)
	async origin(@Arg('id') id: string) {
		return Origin.findOne({
			where: {id},
		});
	}

	@Mutation((returns) => Origin)
	async updateOrigin(@Arg('id') id: string, @Arg('origin') originInput: OriginInput) {
		let origin = await Origin.createQueryBuilder('origin').where('origin.id = :id', {id}).getOne();
		Object.assign(origin, originInput);
		origin.id = id;
		await origin.save();

		return Origin.findOne({
			where: {id},
		});
	}
}

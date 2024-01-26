import {Arg, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Background} from '../entity/Background';
import {BackgroundInput} from '../inputs/BackgroundInput';

@Resolver(() => Background)
@Service()
export class BackgroundResolver {
	@Query((returns) => [Background])
	async backgrounds() {
		return Background.createQueryBuilder('background').orderBy('background.order', 'ASC').getMany();
	}

	@Query((returns) => [Background])
	async findBackgrounds(@Arg('text') text: string) {
		return Background.createQueryBuilder('background')
			.orderBy('background.title', 'ASC')
			.where('background.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
	}

	@Query(() => Background)
	async background(@Arg('id') id: string) {
		return Background.findOne({
			relations: ['feature'],
			where: {id},
		});
	}

	@Mutation((returns) => Background)
	async updateBackground(@Arg('id') id: string, @Arg('background') backgroundInput: BackgroundInput) {
		let background = await Background.createQueryBuilder('background').where('background.id = :id', {id}).getOne();
		Object.assign(background, backgroundInput);
		background.id = id;
		await background.save();

		return Background.findOne({
			relations: ['feature'],
			where: {id},
		});
	}
}

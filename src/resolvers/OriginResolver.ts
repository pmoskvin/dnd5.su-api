import {Arg, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Origin} from '../entity/origin/Origin';
import {OriginInput} from '../inputs/OriginInput';
import {Ability} from '../enums';
import {OriginFilterInput} from '../inputs/OriginFilterInput';

const ruAbilities: Record<Ability, string> = {
	[Ability.Strength]: 'Сила',
	[Ability.Dexterity]: 'Ловкость',
	[Ability.Constitution]: 'Выносливость',
	[Ability.Wisdom]: 'Мудрость',
	[Ability.Intelligence]: 'Интеллект',
	[Ability.Charisma]: 'Харизма',
};

@Resolver(() => Origin)
@Service()
export class OriginResolver {
	@Query((returns) => [Origin])
	async origins(@Arg('filters', () => OriginFilterInput, {nullable: true}) filters?: OriginFilterInput) {
		const query = Origin.createQueryBuilder('origin').orderBy('origin.title', 'ASC');

		if (filters?.abilities?.length) {
			query.andWhere(
				`(${filters.abilities.map((a) => `origin.abilities LIKE '%${ruAbilities[a]}%'`).join(' AND ')})`,
			);
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `origin.source LIKE :source${index}`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, `%${source}%`])),
			);
		}

		return query.getMany();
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
		return Origin.createQueryBuilder('origin')
			.leftJoinAndSelect('origin.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.where('origin.id = :id', {id})
			.getOne();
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

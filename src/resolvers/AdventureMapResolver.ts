import {Arg, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {AdventureMap} from '../entity/map/AdventureMap';

@Resolver(() => AdventureMap)
@Service()
export class AdventureMapResolver {
	@Query(() => [AdventureMap])
	async adventureMaps() {
		return AdventureMap.createQueryBuilder('map')
			.leftJoinAndSelect('map.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.orderBy('map.sortOrder', 'ASC')
			.addOrderBy('map.title', 'ASC')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.getMany();
	}

	@Query(() => AdventureMap)
	async adventureMap(@Arg('id') id: string) {
		return AdventureMap.createQueryBuilder('map')
			.leftJoinAndSelect('map.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.where('map.id = :id', {id})
			.orderBy('imageLinks.sortOrder', 'ASC')
			.getOneOrFail();
	}
}

import {Arg, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {AdventureMap} from '../entity/map/AdventureMap';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

@Resolver(() => AdventureMap)
@Service()
export class AdventureMapResolver {
	@Query(() => [AdventureMap])
	async adventureMaps(@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput) {
		const maps = await AdventureMap.createQueryBuilder('map')
			.leftJoinAndSelect('map.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.orderBy('map.sortOrder', 'ASC')
			.addOrderBy('map.title', 'ASC')
			.addOrderBy('map.id', 'ASC')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.getMany();
		return sliceWindow(maps, window);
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

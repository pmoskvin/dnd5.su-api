import {FieldResolver, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {In} from 'typeorm';
import {MaterialComponent} from '../entity/spell/MaterialComponent';
import {Item} from '../entity/item/Item';

@Resolver(() => MaterialComponent)
@Service()
export class MaterialComponentResolver {
	@Query(() => [MaterialComponent])
	async materialComponents(): Promise<MaterialComponent[]> {
		return MaterialComponent.find({order: {order: 'ASC', title: 'ASC'}});
	}

	@FieldResolver(() => [Item])
	async items(@Root() component: MaterialComponent): Promise<Item[]> {
		const ids = component.itemIds || [];
		if (!ids.length) return [];
		const items = await Item.find({where: {id: In(ids)}});
		return ids.flatMap((id) => items.filter((item) => item.id === id));
	}
}

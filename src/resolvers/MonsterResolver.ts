import {Arg, FieldResolver, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Monster} from '../entity/Monster';
import {MonsterTrait} from '../entity/MonsterTrait';
import {MonsterGroup} from '../entity/MonsterGroup';
import {Item} from '../entity/Item';

@Resolver(() => Monster)
@Service()
export class MonsterResolver {
	@Query((returns) => [Monster])
	async monsters() {
		return Monster.createQueryBuilder('monster')
			.select(['monster.id', 'monster.title', 'monster.cr', 'monster.type', 'monster.typeLine'])
			.orderBy('monster.title', 'ASC')
			.getMany();
	}

	@FieldResolver((returns) => [MonsterTrait])
	async actions(@Root() monster: Monster) {
		return MonsterTrait.createQueryBuilder('trait')
			.addOrderBy('trait.order', 'ASC')
			.where('trait.monsterId = :id', {id: monster.id})
			.andWhere('trait.type = :type', {type: 'Action'})
			.getMany();
	}

	@FieldResolver((returns) => [MonsterTrait])
	async features(@Root() monster: Monster) {
		return MonsterTrait.createQueryBuilder('trait')
			.addOrderBy('trait.order', 'ASC')
			.where('trait.monsterId = :id', {id: monster.id})
			.andWhere('trait.type = :type', {type: 'Feature'})
			.getMany();
	}

	@FieldResolver((returns) => [MonsterTrait])
	async reactions(@Root() monster: Monster) {
		return MonsterTrait.createQueryBuilder('trait')
			.addOrderBy('trait.order', 'ASC')
			.where('trait.monsterId = :id', {id: monster.id})
			.andWhere('trait.type = :type', {type: 'Reaction'})
			.getMany();
	}

	@FieldResolver((returns) => [MonsterTrait])
	async legendaryActions(@Root() monster: Monster) {
		return MonsterTrait.createQueryBuilder('trait')
			.addOrderBy('trait.order', 'ASC')
			.where('trait.monsterId = :id', {id: monster.id})
			.andWhere('trait.type = :type', {type: 'LegendaryAction'})
			.getMany();
	}

	@Query(() => Monster)
	async monster(@Arg('id') id: string) {
		const monster = await Monster.findOne({where: {id: id}});

		if (monster.groupId) {
			const groups = await MonsterGroup.query(
				`
					with recursive parent_users (id, title, description, originalTitle, parent_id, level) AS (
						SELECT id, title, description, originalTitle, parentId, 1 level
						FROM monster_group
						WHERE id = ?
						union all
						SELECT t.id, t.title, t.description, t.originalTitle, t.parentId, level + 1
						FROM monster_group t INNER JOIN parent_users pu
																						ON t.id = pu.parent_id
					)
					SELECT * FROM parent_users;`,
				[monster.groupId],
			);

			monster.groups = groups.reverse();
		}

		// TODO: Добавить признак, что это скакун
		monster.mount = await Item.findOne({where: {id: monster.id}});

		return monster;
	}
}

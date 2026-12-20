import {Arg, Authorized, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {In} from 'typeorm';
import {People} from '../entity/people/People';
import {Specie} from '../entity/specie/Specie';
import {Monster} from '../entity/monster/Monster';
import {MonsterGroup} from '../entity/monster/MonsterGroup';
import {PeopleInput} from '../inputs/PeopleInput';

@Resolver(() => People)
@Service()
export class PeopleResolver {
	@Query(() => People, {nullable: true})
	async people(@Arg('id') id: string) {
		return People.findOneBy({id});
	}

	/** Виды народа: на вкладке «Описание» — «Родственные виды» */
	@FieldResolver(() => [Specie])
	async species(@Root() people: People) {
		return Specie.createQueryBuilder('specie')
			.select(['specie.id', 'specie.title', 'specie.updatedAt'])
			.where('specie.peopleId = :id', {id: people.id})
			.orderBy('specie.title', 'ASC')
			.getMany();
	}

	/** Чудовища из групп народа: «Этот народ в Бестиарии» */
	@FieldResolver(() => [Monster])
	async monsters(@Root() people: People) {
		const groups = await MonsterGroup.find({select: {id: true}, where: {peopleId: people.id}});
		if (!groups.length) return [];
		return Monster.find({
			select: {id: true, title: true, updatedAt: true},
			where: {groupId: In(groups.map((group) => group.id))},
			order: {title: 'ASC'},
		});
	}

	@Mutation(() => People)
	@Authorized('admin')
	async updatePeople(@Arg('id') id: string, @Arg('people') input: PeopleInput) {
		const people = await People.findOneBy({id});
		if (!people) throw new Error('Народ не найден');
		Object.assign(people, input);
		people.id = id;
		await people.save();
		return people;
	}
}

@Resolver(() => Specie)
@Service()
export class SpeciePeopleResolver {
	@FieldResolver(() => People, {nullable: true})
	async people(@Root() specie: Specie) {
		return specie.peopleId ? People.findOneBy({id: specie.peopleId}) : null;
	}
}

@Resolver(() => MonsterGroup)
@Service()
export class MonsterGroupPeopleResolver {
	@FieldResolver(() => People, {nullable: true})
	async people(@Root() group: MonsterGroup) {
		return group.peopleId ? People.findOneBy({id: group.peopleId}) : null;
	}
}

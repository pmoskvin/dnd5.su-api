import {Arg, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Race} from '../entity/Race';
import {RaceInput} from '../inputs/RaceInput';
import {SubRace} from '../entity/SubRace';
import {ClassFeature} from '../entity/ClassFeature';

@Resolver(() => Race)
@Service()
export class RaceResolver {
	@Query((returns) => [Race])
	async races() {
		return Race.createQueryBuilder('race').orderBy('race.title', 'ASC').getMany();
	}

	@Query((returns) => [Race])
	async findRaces(@Arg('text') text: string) {
		return Race.createQueryBuilder('race')
			.orderBy('race.title', 'ASC')
			.where('race.title LIKE :text', {text: '%' + text + '%'})
			.getMany();
	}

	@Query(() => Race)
	async race(@Arg('id') id: string) {
		return Race.createQueryBuilder('race').addOrderBy('race.title', 'ASC').where('race.id = :id', {id}).getOne();
	}

	@FieldResolver(() => [ClassFeature])
	async features(@Root() race: Race) {
		return ClassFeature.find({where: {race: {id: race.id}}, order: {title: 'ASC'}});
	}

	@FieldResolver(() => [SubRace])
	async subRaces(@Root() race: Race) {
		return SubRace.find({
			where: {race: {id: race.id}},
			order: {title: 'ASC', features: {title: 'ASC'}},
		});
	}

	@Mutation((returns) => Race)
	async updateRace(@Arg('id') id: string, @Arg('race') raceInput: RaceInput) {
		let race = await Race.createQueryBuilder('race').where('race.id = :id', {id}).getOne();
		Object.assign(race, raceInput);
		race.id = id;
		await race.save();

		return Race.createQueryBuilder('race').where('race.id = :id', {id}).getOne();
	}
}

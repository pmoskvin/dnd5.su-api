import {Arg, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {SubRace} from '../entity/SubRace';
import {ClassFeature} from '../entity/ClassFeature';
import {SubRaceInput} from '../inputs/SubRaceInput';
import {SubClass} from '../entity/SubClass';
import {Class} from '../entity/Class';
import {Race} from '../entity/Race';

@Resolver(() => SubRace)
@Service()
export class SubRaceResolver {
	@Query(() => SubRace)
	async subRace(@Arg('id') id: string) {
		const subRace = await SubRace.findOne({where: {id}});
		const race = await Race.findOne({where: {id: subRace?.raceId}});
		subRace.raceTitle = race.title;
		return subRace;
	}

	@FieldResolver(() => [ClassFeature])
	async features(@Root() subRace: SubRace) {
		return ClassFeature.find({where: {subRace: {id: subRace.id}}, order: {title: 'ASC'}});
	}

	@Mutation((returns) => SubRace)
	async updateSubRace(@Arg('id') id: string, @Arg('subRace') subRaceInput: SubRaceInput) {
		let subRace = await SubRace.createQueryBuilder('subRace').where('subRace.id = :id', {id}).getOne();
		Object.assign(subRace, subRaceInput);
		subRace.id = id;
		await subRace.save();

		return SubRace.createQueryBuilder('subRace').where('subRace.id = :id', {id}).getOne();
	}
}

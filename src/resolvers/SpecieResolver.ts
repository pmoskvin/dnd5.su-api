import {Arg, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {Specie} from '../entity/specie/Specie';
import {stemLikeTerms} from '../search/text';
import {SpecieInput} from '../inputs/SpecieInput';
import {Feature} from '../entity/feature/Feature';

@Resolver(() => Specie)
@Service()
export class SpecieResolver {
	@Query((returns) => [Specie])
	async species() {
		return Specie.createQueryBuilder('specie').orderBy('specie.title', 'ASC').getMany();
	}

	@Query((returns) => [Specie])
	async findSpecies(@Arg('text') text: string) {
		let qb = Specie.createQueryBuilder('specie').orderBy('specie.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`specie.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@Query(() => Specie)
	async specie(@Arg('id') id: string) {
		return Specie.createQueryBuilder('specie')
			.leftJoinAndSelect('specie.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.addOrderBy('specie.title', 'ASC')
			.where('specie.id = :id', {id})
			.getOne();
	}

	@FieldResolver(() => [Feature])
	async features(@Root() specie: Specie) {
		return Feature.find({where: {specie: {id: specie.id}}, order: {title: 'ASC'}});
	}

	@Mutation((returns) => Specie)
	async updateSpecie(@Arg('id') id: string, @Arg('specie') specieInput: SpecieInput) {
		let specie = await Specie.createQueryBuilder('specie').where('specie.id = :id', {id}).getOne();
		Object.assign(specie, specieInput);
		specie.id = id;
		await specie.save();

		return Specie.createQueryBuilder('specie').where('specie.id = :id', {id}).getOne();
	}
}

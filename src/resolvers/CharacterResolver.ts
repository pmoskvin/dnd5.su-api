import {Class} from '../entity/class/Class';
import {Arg, FieldResolver, Mutation, Query, Resolver, Root} from 'type-graphql';
import {Service} from 'typedi';
import {ClassInput} from '../inputs/ClassInput';
import {Feature} from '../entity/feature/Feature';
import {SubClass} from '../entity/class/SubClass';
import {Spell} from '../entity/spell/Spell';
import {Character} from '../entity/character/Character';
import onlyUnique from '../lib/onlyUnique';
import {In} from 'typeorm';
import {Specie} from '../entity/specie/Specie';
import {CharacterInput} from '../inputs/CharacterInput';

@Resolver(() => Character)
@Service()
export class CharacterResolver {
	@Query((returns) => [Character])
	async characters() {
		return Character.createQueryBuilder('character').orderBy('character.name', 'ASC').getMany();
	}

	@Query(() => Character)
	async character(@Arg('id') id: string) {
		const character = await Character.createQueryBuilder('character').where('character.id = :id', {id}).getOne();
		const spellIds = [...character.cantripIds, ...character.spellIds, ...character.preparingSpellIds]
			.map((s) => s.id)
			.filter(onlyUnique);
		const spells = await Spell.find({where: {id: In(spellIds)}, order: {title: 'ASC'}});
		const specie = await Specie.createQueryBuilder('specie')
			.where('specie.id = :id', {id: character.specieId})
			.getOne();
		const classIds = character.classLevels.map((cl) => cl.classId);
		const classes = await Class.find({where: {id: In(classIds)}, order: {title: 'ASC'}});
		const subClassIds = character.classLevels.map((cl) => cl.subClassId);
		const subClasses = await SubClass.find({where: {id: In(subClassIds)}, order: {title: 'ASC'}});

		return {...character, spells, specie, classes, subClasses};
	}

	@Mutation((returns) => Character)
	async createCharacter(@Arg('item') characterInput: CharacterInput) {
		// TODO проверять, что это тот пользователь

		const character = Character.create(characterInput as any);
		const {id} = await character.save();

		return this.character(id);
	}
}

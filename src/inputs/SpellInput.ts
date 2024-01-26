import {Field, InputType} from 'type-graphql';
import {ClassInput} from './ClassInput';
import SourceInput from './SourceInput';
import {SpellSchool} from '../enums';

@InputType()
export class SpellInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field(() => [String], {nullable: true})
	alternativeTitles: string[];

	@Field({nullable: true})
	description!: string;

	@Field({nullable: true})
	level: number;

	@Field(() => SpellSchool, {nullable: true})
	school: SpellSchool;
}

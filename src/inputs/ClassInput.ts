import {Field, InputType} from 'type-graphql';
import {JsonScalar} from '../JsonScalar';
import {FeatureInput} from './FeatureInput';
import {SubClassInput} from './SubClassInput';
import SourceInput from './SourceInput';

@InputType()
export class ClassInput {
	@Field({nullable: true})
	id!: string;

	@Field({nullable: true})
	title!: string;

	@Field({nullable: true})
	originalTitle!: string;

	@Field({nullable: true})
	description!: string;

	@Field({nullable: true})
	proficiencies!: string;

	@Field({nullable: true})
	shortDescription?: string;

	@Field({nullable: true})
	hitDie!: number;

	@Field(() => [String], {nullable: true})
	primaryAbility?: string[];

	@Field(() => [String], {nullable: true})
	saves: string[];

	@Field({nullable: true})
	equipment: string;

	@Field({nullable: true})
	subClassTitle: string;

	@Field({nullable: true})
	subClassDescription: string;

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field(() => [String], {nullable: true})
	columns: string[];

	@Field(() => JsonScalar, {nullable: true})
	levels: any;

	@Field({nullable: true})
	order: number;

	@Field({nullable: true})
	hasSpells: boolean;

	@Field(() => [FeatureInput], {nullable: true})
	features: FeatureInput[];

	@Field(() => [SubClassInput], {nullable: true})
	subClasses: SubClassInput[];
}

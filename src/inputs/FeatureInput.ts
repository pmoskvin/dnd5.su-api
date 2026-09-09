import {Field, InputType} from 'type-graphql';
import {Feature} from '../entity/feature/Feature';
import {Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class FeatureInput implements Partial<Feature> {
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
	prerequisite!: string;

	@Field(() => [String], {nullable: true})
	levels: string[];

	@Field(() => [String], {nullable: true})
	levelTitles: string[];
}

import {Field, InputType} from 'type-graphql';
import {Feat} from '../entity/Feat';
import {Source} from '../enums';
import SourceInput from './SourceInput';

@InputType()
export class FeatInput implements Partial<Feat> {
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

	@Field(() => [SourceInput!], {nullable: true})
	source: SourceInput[];

	@Field({nullable: true})
	order: number;
}

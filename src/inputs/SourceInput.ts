import {Field, InputType, Int} from 'type-graphql';

@InputType()
export default class SourceInput {
	@Field()
	book: string;

	@Field(() => Int)
	page: number;
}

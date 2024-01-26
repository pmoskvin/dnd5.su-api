import {GraphQLScalarType} from 'graphql';

export const Any = new GraphQLScalarType({
	name: 'Any',
	description: 'Any',

	serialize(value): string {
		// check the type of received value
		return value;
	},
	parseValue(value: string) {
		// check the type of received value
		return value;
	},
});

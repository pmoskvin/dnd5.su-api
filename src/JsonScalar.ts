import {GraphQLScalarType} from 'graphql';

export const JsonScalar = new GraphQLScalarType({
	name: 'JSON',
	description: 'JSON',

	serialize(value): string {
		// check the type of received value
		return JSON.parse(value);
	},
	parseValue(value: string) {
		// check the type of received value
		return JSON.stringify(value);
	},
});

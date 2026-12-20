import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Feat} from '../entity/feat/Feat';
import {stemLikeTerms} from '../search/text';
import {FeatInput} from '../inputs/FeatInput';
import {FeatFilterInput} from '../inputs/FeatFilterInput';
import {Ability} from '../enums';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

const ALL_ABILITIES = Object.values(Ability);

function abilityIncreases(features: {props?: any; choose?: any}[]): Set<string> {
	const result = new Set<string>();
	const visitProps = (props: any) => {
		for (const key of Object.keys(props?.abilityIncrease || {})) {
			if (ALL_ABILITIES.includes(key as Ability)) result.add(key);
		}
	};
	const visitChoose = (choose: any) => {
		for (const group of (Array.isArray(choose) ? choose : []).flat()) {
			if (!group) continue;
			const options = Array.isArray(group.options) ? group.options.flat() : [];
			if (group.type === 'ability' && group.params?.increase) {
				const keys = options.filter((option: any) => typeof option === 'string');
				for (const key of keys.length ? keys : ALL_ABILITIES) result.add(key);
			}
			for (const option of options) {
				if (option && typeof option === 'object') {
					visitProps(option.props);
					visitChoose(option.choose);
				}
			}
		}
	};
	for (const feature of features) {
		visitProps(feature.props);
		visitChoose(feature.choose);
	}
	return result;
}

@Resolver(() => Feat)
@Service()
export class FeatResolver {
	@Query(() => [Feat])
	async feats(
		@Arg('filters', () => FeatFilterInput, {nullable: true}) filters?: FeatFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = Feat.createQueryBuilder('feat').addOrderBy('feat.title', 'ASC').addOrderBy('feat.id', 'ASC');

		if (filters?.categories?.length) {
			query.andWhere('feat.category IN (:...categories)', {categories: filters.categories});
		}

		if (filters?.sources?.length) {
			query.andWhere(
				`(${filters.sources.map((_, index) => `feat.source LIKE :source${index}`).join(' OR ')})`,
				Object.fromEntries(filters.sources.map((source, index) => [`source${index}`, `%${source}%`])),
			);
		}

		if (!filters?.abilities?.length) return sliceWindow(await query.getMany(), window);

		const feats = await query.leftJoinAndSelect('feat.features', 'features').getMany();
		return sliceWindow(
			feats.filter((feat) => {
				const increases = abilityIncreases(feat.features || []);
				return filters.abilities.some((ability) => increases.has(ability));
			}),
			window,
		);
	}

	@Query(() => Feat)
	async feat(@Arg('id') id: string) {
		return Feat.createQueryBuilder('feat')
			.leftJoinAndSelect('feat.imageLinks', 'imageLinks')
			.leftJoinAndSelect('imageLinks.image', 'image')
			.leftJoinAndSelect('feat.features', 'features')
			.addOrderBy('imageLinks.sortOrder', 'ASC')
			.addOrderBy('features.order', 'ASC')
			.where('feat.id = :id', {id})
			.getOne();
	}

	@Query((returns) => [Feat])
	@Authorized('admin')
	async findFeat(@Arg('text') text: string) {
		let qb = Feat.createQueryBuilder('feat').addOrderBy('feat.title', 'ASC');
		for (const [i, stem] of stemLikeTerms(text).entries()) {
			qb = qb.andWhere(`feat.title LIKE :s${i}`, {[`s${i}`]: `%${stem}%`});
		}
		return qb.getMany();
	}

	@Mutation((returns) => Feat)
	async updateFeat(@Arg('id') id: string, @Arg('feat') featInput: FeatInput) {
		let feat = await Feat.createQueryBuilder('feat').where('feat.id = :id', {id}).getOne();
		Object.assign(feat, featInput);
		feat.id = id;
		await feat.save();

		return Feat.createQueryBuilder('feat').where('feat.id = :id', {id}).getOne();
	}
}

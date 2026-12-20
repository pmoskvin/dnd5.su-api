import {Arg, Authorized, Mutation, Query, Resolver} from 'type-graphql';
import {Service} from 'typedi';
import {Bastion} from '../entity/Bastion';
import {BastionInput} from '../inputs/BastionInput';
import {BastionFilterInput} from '../inputs/BastionFilterInput';
import {ListWindowInput, sliceWindow} from '../inputs/ListWindowInput';

const ID_PATTERN = /^[a-z0-9]+(-[a-z0-9]+)*$/;
const KINDS = ['basic', 'special'];

@Resolver(() => Bastion)
@Service()
export class BastionResolver {
	@Query(() => [Bastion])
	async bastions(
		@Arg('filters', () => BastionFilterInput, {nullable: true}) filters?: BastionFilterInput,
		@Arg('window', () => ListWindowInput, {nullable: true}) window?: ListWindowInput,
	) {
		const query = Bastion.createQueryBuilder('bastion')
			.select([
				'bastion.id',
				'bastion.title',
				'bastion.originalTitle',
				'bastion.alternativeTitles',
				'bastion.kind',
				'bastion.level',
				'bastion.orders',
				'bastion.sortOrder',
				'bastion.updatedAt',
			])
			.orderBy('bastion.sortOrder', 'ASC')
			.addOrderBy('bastion.title', 'ASC')
			.addOrderBy('bastion.id', 'ASC');

		if (filters?.kinds?.length) {
			query.andWhere('bastion.kind IN (:...kinds)', {kinds: filters.kinds});
		}

		if (filters?.levels?.length) {
			query.andWhere('bastion.level IN (:...levels)', {levels: filters.levels});
		}

		if (filters?.orders?.length) {
			query.andWhere(
				`(${filters.orders.map((_, index) => `FIND_IN_SET(:order${index}, bastion.orders)`).join(' OR ')})`,
				Object.fromEntries(filters.orders.map((order, index) => [`order${index}`, order])),
			);
		}

		return sliceWindow(await query.getMany(), window);
	}

	@Query(() => Bastion)
	async bastion(@Arg('id') id: string) {
		return Bastion.findOne({where: {id}});
	}

	@Mutation(() => Bastion)
	@Authorized('admin')
	async createBastion(@Arg('id') id: string, @Arg('bastion') input: BastionInput) {
		if (!ID_PATTERN.test(id)) throw new Error('Адрес — латиница в нижнем регистре, цифры и дефисы');
		if (await Bastion.existsBy({id})) throw new Error(`Запись «${id}» уже есть`);
		this.checkKind(input.kind);
		await Bastion.create({...input, id} as Partial<Bastion>).save();
		return this.bastion(id);
	}

	@Mutation(() => Bastion)
	@Authorized('admin')
	async updateBastion(@Arg('id') id: string, @Arg('bastion') input: BastionInput) {
		const bastion = await Bastion.findOneBy({id});
		if (!bastion) throw new Error('Запись не найдена');
		if (input.kind !== undefined) this.checkKind(input.kind);
		Object.assign(bastion, input);
		bastion.id = id;
		await bastion.save();
		return this.bastion(id);
	}

	@Mutation(() => Boolean)
	@Authorized('admin')
	async deleteBastion(@Arg('id') id: string) {
		const result = await Bastion.delete({id});
		if (!result.affected) throw new Error('Запись не найдена');
		return true;
	}

	private checkKind(kind?: string) {
		if (kind && !KINDS.includes(kind)) throw new Error(`Вид записи — одно из: ${KINDS.join(', ')}`);
	}
}

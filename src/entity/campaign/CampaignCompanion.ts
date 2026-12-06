import {BaseEntity, Column, CreateDateColumn, Entity, Generated, Index, PrimaryColumn, UpdateDateColumn} from 'typeorm';
import {Field, InputType, Int, ObjectType} from 'type-graphql';

/** предмет спутника: из справочника или свой, без веса и цены */
@ObjectType()
@InputType('CompanionItemInput')
export class CompanionItem {
	@Field({nullable: true})
	itemId?: string;

	@Field()
	title: string;

	@Field(() => Int)
	count: number;
}

/** ячейки заклинаний: круг и сколько их всего */
@ObjectType()
@InputType('CompanionSlotInput')
export class CompanionSlot {
	@Field(() => Int)
	level: number;

	@Field(() => Int)
	max: number;

	@Field(() => Int)
	spent: number;
}

/**
 * спутник компании — персонаж мастера поверх блока параметров чудовища: свои ПЗ, заклинания из списка класса,
 * ячейки и предметы, без классов и уровней. Хранится в компании, мастер отдаёт его игроку, ПЗ ведёт игрок
 */
@Entity()
@ObjectType()
export class CampaignCompanion extends BaseEntity {
	@PrimaryColumn('uuid')
	@Generated('uuid')
	@Field()
	id: string;

	@Index()
	@Column()
	@Field()
	campaignId: string;

	@Column()
	@Field()
	monsterId: string;

	@Column()
	@Field()
	name: string;

	@Column({nullable: true})
	@Field({nullable: true})
	tokenPath?: string;

	/** бланк игрока, который ведёт спутника; без него спутник у мастера */
	@Index()
	@Column({nullable: true})
	@Field({nullable: true})
	ownerSheetId?: string;

	@Column({default: 1})
	@Field(() => Int)
	hp: number;

	@Column({default: 1})
	@Field(() => Int)
	hpMax: number;

	@Column({default: 0})
	@Field(() => Int)
	tempHp: number;

	@Column({nullable: true})
	@Field(() => Int, {nullable: true})
	ac?: number;

	@Column({type: 'json', nullable: true})
	conditions: string[] | null;

	@Field(() => [String])
	get conditionList(): string[] {
		return this.conditions || [];
	}

	/** класс, из списка которого берутся заклинания */
	@Column({nullable: true})
	@Field({nullable: true})
	spellClassId?: string;

	@Column({type: 'json', nullable: true})
	spells: string[] | null;

	@Field(() => [String])
	get spellIds(): string[] {
		return this.spells || [];
	}

	@Column({type: 'json', nullable: true})
	slots: CompanionSlot[] | null;

	@Field(() => [CompanionSlot])
	get spellSlots(): CompanionSlot[] {
		return this.slots || [];
	}

	@Column({type: 'json', nullable: true})
	items: CompanionItem[] | null;

	@Field(() => [CompanionItem])
	get itemList(): CompanionItem[] {
		return this.items || [];
	}

	@Column({type: 'text', nullable: true})
	@Field({nullable: true})
	notes?: string;

	@CreateDateColumn({precision: 6})
	@Field(() => Date)
	createdAt: Date;

	@UpdateDateColumn({precision: 6})
	@Field(() => Date)
	updatedAt: Date;
}

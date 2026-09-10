import {BaseEntity, UpdateDateColumn} from 'typeorm';
import {Field, ObjectType} from 'type-graphql';

/**
 * База сущностей справочника: updatedAt — время последнего изменения записи.
 *
 * Значение ставит сама MySQL (DEFAULT и ON UPDATE CURRENT_TIMESTAMP), поэтому оно обновляется
 * и при правке через API, и при SQL-правках на проде. ORM колонку не пишет (insert/update: false),
 * даже если в объект сущности что-то присвоили: явно задать updatedAt нельзя.
 */
// в type-graphql 2 тип, на который никто не ссылается, в схему не попадает — наследники получают только поле
@ObjectType()
export abstract class TimestampedEntity extends BaseEntity {
	@UpdateDateColumn({precision: 6, insert: false, update: false, onUpdate: 'CURRENT_TIMESTAMP(6)'})
	@Field(() => Date)
	updatedAt: Date;
}

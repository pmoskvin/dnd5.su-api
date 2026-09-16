import {Entity} from 'typeorm';
import {SpellBase} from './SpellBase';

@Entity()
export class LegacySpell extends SpellBase {}

export type Role
  = | 'Wall'
    | 'Floor'
    | 'Surface'
    | 'Decoration'
    | 'Door'
    | 'StairsUp'
    | 'StairsDown'
    | 'Vault'
    | 'Void';

export interface RoleCell {
  /** Decoration overlay rendered on top of the base tile. */
  decoration?: { role: 'Decoration'; variant?: string };
  role: Role;
  /** Free-form metadata for L4 validation profiles and L5 populator filters. */
  tags?: ReadonlyArray<string>;
  /** Primary discriminator for tile binding, role-relative. */
  variant?: string;
}

export type RoleGrid = RoleCell[][];

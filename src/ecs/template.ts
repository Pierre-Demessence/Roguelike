export interface EntityTemplate {
  readonly name: string;
  readonly components?: Readonly<Record<string, unknown>>;
  readonly tags?: readonly string[];
}

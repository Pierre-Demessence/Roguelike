export interface StartingEquipmentEntry {
  baseTypeId: string;
  materialId: string;
}

export interface GameClass {
  id: string;
  name: string;
  fgColor: string;
  startingEquipment: StartingEquipmentEntry[];
}

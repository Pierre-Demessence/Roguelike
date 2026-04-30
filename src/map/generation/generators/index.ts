import { registerGenerator } from '../generator-registry';
import { CellularAutomataGenerator } from './cellular-automata';
import { LakeGenerator } from './lake';
import { PlaceStairsGenerator } from './place-stairs';
import { RoomsCorridorsGenerator } from './rooms-corridors';
import { TrimToFloorGenerator } from './trim-to-floor';

export { CellularAutomataGenerator, LakeGenerator, PlaceStairsGenerator, RoomsCorridorsGenerator, TrimToFloorGenerator };

registerGenerator('rooms_corridors', (params) => {
  return new RoomsCorridorsGenerator({
    maxRooms: (params.maxRooms as number) ?? 12,
    roomMaxSize: (params.roomMaxSize as number) ?? 10,
    roomMinSize: (params.roomMinSize as number) ?? 4,
  });
});

registerGenerator('place_stairs', () => new PlaceStairsGenerator());

registerGenerator('cellular_automata', (params) => {
  return new CellularAutomataGenerator({
    fillProbability: (params.fillProbability as number) ?? 0.45,
    floorThreshold: params.floorThreshold as number | undefined,
    iterations: (params.iterations as number) ?? 4,
    wallThreshold: params.wallThreshold as number | undefined,
  });
});

registerGenerator('lake', (params) => {
  return new LakeGenerator({
    sizeRatio: (params.sizeRatio as number) ?? 0.05,
    surface: (params.surface as string) ?? 'water',
  });
});

registerGenerator('trim_to_floor', (params) => {
  return new TrimToFloorGenerator({
    ringThickness: params.ringThickness as number | undefined,
  });
});

import { registerGenerator } from '../generator-registry';
import { ConnectorsGenerator } from './connectors';
import { PlaceStairsGenerator } from './place-stairs';
import { RoomsCorridorsGenerator } from './rooms-corridors';

export { ConnectorsGenerator, PlaceStairsGenerator, RoomsCorridorsGenerator };

registerGenerator('rooms_corridors', (params) => {
  return new RoomsCorridorsGenerator({
    maxRooms: (params.maxRooms as number) ?? 12,
    roomMaxSize: (params.roomMaxSize as number) ?? 10,
    roomMinSize: (params.roomMinSize as number) ?? 4,
  });
});

registerGenerator('place_stairs', () => new PlaceStairsGenerator());

registerGenerator('connectors', () => new ConnectorsGenerator());

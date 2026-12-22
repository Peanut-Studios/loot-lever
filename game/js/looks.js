// What every prize looks like: one function per prize id, drawing with the plush kit (plush.js).
// One file per machine in looks/. A function may return { finish: 'gold' | 'pearl' } for a whole-body finish.
import { pets } from './looks/pets.js';
import { sea } from './looks/sea.js';
import { snack } from './looks/snack.js';
import { spooky } from './looks/spooky.js';
import { space } from './looks/space.js';
import { myth } from './looks/myth.js';

export const LOOKS = { ...pets, ...sea, ...snack, ...spooky, ...space, ...myth };

// Everything that can be put on the stage. size is the real height (h) or length (l) in metres.
const P = (id, name, tags) => ({ id, name, kind: 'human', group: 'People', file: `people/${id}.glb`, tags });
const W = (group, kind, id, name, dim, size, o = {}) => ({ id, name, kind, group, file: `world/${o.f || id}.glb`, thumb: id, [dim]: size, ...o });
const C = (id, name, h, o) => W('Creatures', 'creature', id, name, 'h', h, o);
const V = (id, name, l, o) => W('Vehicles', 'vehicle', id, name, 'l', l, o);
const S = (id, name, h, o) => W('Buildings', 'prop', id, name, 'h', h, o);
const F = (id, name, h, o) => W('Furniture', 'prop', id, name, 'h', h, { yaw: -Math.PI / 2, tint: '#8a6446', ...o });
const N = (id, name, h, o) => W('Nature', 'prop', id, name, 'h', h, o);
const O = (id, name, h, o) => W('Objects', 'prop', id, name, 'h', h, o);
const H = (id, name, l, o) => W('Hand props', 'prop', id, name, 'l', l, { held: true, ...o });
const FIRE = { color: '#ff8a3c', int: 20, dist: 14, flicker: 1 };

export const CATALOG = [
  P('detective', 'Detective', 'man inspector cop hat'), P('businesswoman', 'Executive', 'businesswoman woman boss lady'),
  P('police_officer_usa', 'Police officer', 'cop policeman guard'), P('soldier', 'Soldier', 'army trooper marine'),
  P('covert_spy', 'Spy', 'agent assassin'), P('gangster', 'Gangster', 'thug criminal'), P('masked_robber', 'Masked robber', 'thief burglar villain killer'),
  P('mob_boss', 'Mob boss', 'mafia villain'), P('cyberpunk_hacker', 'Hacker', 'cyberpunk'), P('wasteland_survivor', 'Survivor', 'wasteland wanderer hero'),
  P('adventurer', 'Adventurer', 'explorer hero heroine'), P('explorer', 'Explorer', 'hiker'), P('teen', 'Teen', 'girl kid student'),
  P('schoolgirl', 'Student', 'girl schoolgirl child'), P('elder', 'Elder', 'old man grandfather grandpa'), P('nurse', 'Nurse', 'doctor medic'),
  P('chef', 'Chef', 'cook waiter'), P('bride', 'Bride', 'wedding'), P('party_girl', 'Party guest', 'woman dancer friend'), P('athletic_man', 'Athletic man', 'man guy runner person'),

  C('horse', 'Horse', 1.75), C('cow', 'Cow', 1.55), C('pug', 'Pug', .36, { tags: 'dog puppy' }), C('sheep', 'Sheep', .95), C('pig', 'Pig', .85), C('zebra', 'Zebra', 1.6), C('llama', 'Llama', 1.7),
  C('rat', 'Giant rat', .7, { tags: 'mouse' }), C('spider', 'Giant spider', 1.1), C('trex', 'T. rex', 4.6, { tags: 'dinosaur tyrannosaurus trex' }), C('velociraptor', 'Velociraptor', 1.7, { tags: 'raptor dinosaur' }), C('triceratops', 'Triceratops', 2.7, { tags: 'dinosaur' }),
  C('dragon', 'Dragon', 2.6, { fly: 1.5 }), C('bat', 'Giant bat', 1.2, { fly: 1.6 }), C('zombiesmooth', 'Zombie', 1.8, { tint: '#9db08a', tags: 'undead' }), C('skeleton', 'Skeleton', 1.7), C('slime', 'Slime', .9, { tags: 'blob' }),
  C('alien', 'Alien', 1.7), C('robot', 'Robot', 1.9, { tags: 'android droid' }), C('george', 'Tall mech', 3.4, { tags: 'mech' }), C('leela', 'Walker mech', 2.8, { tags: 'mech' }), C('enemy_flying', 'Drone', .8, { fly: 1.8, tags: 'drone' }),
  C('shark', 'Shark', 1.3, { fly: 1.6, swim: 1 }), C('dolphin', 'Dolphin', .95, { fly: 1.5, swim: 1 }), C('whale', 'Whale', 3.4, { fly: 3, swim: 1 }),

  V('car_cop', 'Police car', 4.8, { tags: 'cop car cruiser' }), V('car_taxi', 'Taxi', 4.7, { tags: 'cab' }), V('car_normalcar1', 'Saloon', 4.6, { tags: 'car sedan' }), V('car_normalcar2', 'Hatchback', 3.9, { tags: 'car' }), V('car_suv', 'SUV', 4.8, { tags: 'car jeep truck' }), V('car_sportscar', 'Sports car', 4.4, { tags: 'racecar' }),
  V('bus', 'Bus', 9.5, { yaw: Math.PI / 2, tint: '#a33a30' }), V('schoolbus', 'School bus', 9, { yaw: Math.PI / 2, tint: '#e5a823' }), V('ambulance', 'Ambulance', 6), V('train', 'Tram', 11, { tint: '#3c5f86', tags: 'train tram' }),
  V('squareframebicycle', 'Bicycle', 1.75, { tags: 'bike' }), V('tank2', 'Tank', 7, { yaw: Math.PI / 2, tags: 'panzer' }), V('boat', 'Rowing boat', 3.4), V('viking_boat', 'Viking ship', 11, { tags: 'longship ship' }),
  V('spaceship', 'Shuttle', 9, { fly: 1.2, tags: 'spaceship ufo' }), V('spaceship3', 'Fighter ship', 9, { fly: 1.5, tags: 'spaceship starfighter' }),

  S('building1_large', 'Long townhouse', 13), S('building1_small', 'Townhouse', 13), S('building2_large', 'Gabled block', 15), S('building2_small', 'Gabled house', 13), S('building3_big', 'Brick block', 14.5), S('building3_small', 'Brick house', 14.5), S('building4', 'Corner block', 15, { tint: '#c9b99a' }),
  S('house1', 'Wooden house', 8), S('house2', 'Cottage', 7), S('barn', 'Barn', 8), S('silo', 'Silo', 11), S('towerwindmill', 'Windmill', 14), S('watertower', 'Water tower', 11), S('well', 'Well', 2.5), S('marketstand_1', 'Market stand', 2.6, { tags: 'stall' }),
  S('column', 'Column', 4.2), S('column_broken2', 'Broken column', 2.4), S('modularstonewall', 'Stone wall', 3), S('modularstonewall_top', 'Stone wall top', 3.3), S('entrance2', 'Stone arch', 3.2, { tags: 'arch gate' }), S('modularfloor', 'Stone floor', .12), S('fence', 'Fence', 1.15),

  F('chair', 'Chair', 1.05), F('chaircushioned', 'Cushioned chair', 1.1), F('chairhandle', 'Armchair', .9), F('stool', 'Stool', .5), F('table', 'Table', .76), F('coffeetable', 'Coffee table', .42), F('table_big', 'Long table', .8, { tint: null, yaw: 0 }),
  F('sofa', 'Armchair sofa', .85, { tint: '#5e6d72' }), F('sofadouble', 'Sofa', .85, { tint: '#5e6d72', tags: 'couch' }), F('sofalong', 'Corner sofa', .85, { tint: '#73574f' }), F('bed', 'Bed', .85, { tint: '#8c8576' }), F('bedking', 'Double bed', .9, { tint: '#8c8576' }),
  F('bookcaselargebooks', 'Bookcase', 2.2), F('bookcasebooks', 'Narrow bookcase', 2.2), F('closet', 'Wardrobe', 2.1), F('closet2', 'Cupboard', 1.3), F('vase', 'Vase', .34, { tint: '#5d7f8c' }), F('plant', 'Pot plant', .55, { tint: '#55794a' }),
  F('lamp', 'Floor lamp', 1.6, { tint: '#d9c9a4', glow: { y: .86, color: '#ffd3a0', int: 20, dist: 13 } }), F('lamp2', 'Tall lamp', 1.7, { tint: '#d9c9a4', glow: { y: .86, color: '#ffd3a0', int: 20, dist: 13 } }), F('carpet', 'Carpet', .04, { tint: null, yaw: 0, l: 3.6, h: undefined }),

  N('tree1', 'Round tree', 6, { green: 1 }), N('tree2', 'Forked tree', 7, { green: 1 }), N('tree3', 'Full tree', 6.5, { green: 1 }), N('tree4', 'Tall tree', 9, { green: 1 }), N('palmtree_4', 'Palm tree', 6.5), N('cactus_4', 'Cactus', 1.9),
  N('bush1', 'Bush', 1.4, { green: 1 }), N('bush2', 'Low bush', .9, { green: 1 }), N('bush3', 'Tall bush', 1.7, { green: 1 }), N('grass2', 'Grass', .45, { green: 1 }), N('grass3', 'Tall grass', .6, { green: 1 }), N('rock1', 'Boulder', 1.4), N('rock2', 'Rock', .8), N('rock3', 'Standing rock', 2), N('hay', 'Hay bundle', 1.3), N('woodlog', 'Log', .4),

  O('streetlight_single', 'Street lamp', 4.6, { glow: { y: .86, color: '#ffd9a0', int: 45, dist: 22 } }), O('streetlight_double', 'Double street lamp', 4.8, { glow: { y: .86, color: '#ffd9a0', int: 55, dist: 24 } }), O('trafficlight_2', 'Traffic light', 5), O('sign_stop', 'Stop sign', 2.6), O('trafficcone', 'Traffic cone', .7, { tint: '#d9642b' }), O('trashcan', 'Wheelie bin', 1.1, { tags: 'trash bin' }), O('sign_1', 'Neon sign', .9),
  O('barrel', 'Barrel', 1), O('crate', 'Crate', .9, { tags: 'box' }), O('chest_gold', 'Treasure chest', .95), O('cart', 'Cart', 1.9), O('tent', 'Tent', 2), O('bonfire_fire', 'Campfire', .8, { glow: { y: .9, ...FIRE }, tags: 'fire bonfire' }), O('woodfire', 'Wood fire', .7, { glow: { y: .9, ...FIRE } }),
  O('torch_wall', 'Wall torch', 1.1, { glow: { y: .95, ...FIRE } }), O('candelabrum_tall', 'Candelabrum', 1.7, { glow: { y: 1, color: '#ffb35c', int: 14, dist: 11, flicker: 1 } }), O('bones', 'Bones', .35), O('computer', 'Terminal', 1.6), O('firstaidkit_hard', 'First aid kit', .3), O('radio', 'Radio', .4),

  H('pistol_1', 'Pistol', .22, { tags: 'gun' }), H('shotgun_1', 'Shotgun', 1), H('phone', 'Phone', .16), H('sword', 'Sword', 1.05), H('katana', 'Katana', 1.05), H('axe', 'Axe', .9), H('spear', 'Spear', 2.1), H('shield_round', 'Round shield', .75), H('bow_wooden', 'Bow', 1.4), H('torch', 'Torch', .6, { glow: { y: .9, ...FIRE } }), H('woodentorch_fire', 'Wooden torch', .7, { glow: { y: .9, ...FIRE } }), H('backpack', 'Backpack', .5), H('waterbottle_1', 'Bottle', .26), H('soda', 'Soda cup', .24), H('burger', 'Burger', .14),

  ...[['box', 'Box', 1], ['ball', 'Ball', .5], ['cylinder', 'Pillar', 2], ['wall', 'Wall', 3], ['ramp', 'Ramp', 1], ['steps', 'Steps', .8], ['platform', 'Platform', .4], ['door', 'Door', 2.1], ['window', 'Window wall', 3], ['screen', 'Green screen', 4], ['road', 'Road', .12], ['floor', 'Room floor', .02], ['ceiling', 'Room ceiling', .1], ['mark', 'Tape cross', .01]].map(([id, name, h]) => ({ id, name, h, kind: 'prop', group: 'Blocks', shape: id })),
];
export const GROUPS = ['People', 'Creatures', 'Vehicles', 'Furniture', 'Objects', 'Hand props', 'Nature', 'Buildings', 'Blocks', 'Lights'];
export const LIGHTS = [
  { id: 'spot', name: 'Spotlight', kind: 'light', group: 'Lights', light: 'spot' },
  { id: 'point', name: 'Bulb', kind: 'light', group: 'Lights', light: 'point' },
  { id: 'soft', name: 'Soft key light', kind: 'light', group: 'Lights', light: 'soft' },
];
CATALOG.push(...LIGHTS);
export const byId = Object.fromEntries(CATALOG.map(a => [a.id, a]));
byId.camera = { id: 'camera', name: 'Camera', kind: 'camera', group: 'Cameras' };

// ---- moves -------------------------------------------------------------
export const LOOPS = new Set(`Idle|Crouch idle|Walk|Slouch walk|Model walk (catwalk)|Run|Walk backwards|Strafe left|Strafe right|Jump (in air)|Carry idle|Carry walk|Head-load idle|Head-load walk|Tread water|Swim forward (front crawl)|Swim breaststroke|Swim backstroke|Climb ladder up|Climb ladder down|Ledge hang|Talk with gestures|Phone call|Texting|Take a picture|Lean on wall|Look around|Sweep|Write on the board|Wave|Cheer|Laugh|Laugh hard|Talk|Cry|Clap|Dance (groove)|Dance (party bounce)|Sit idle (chair)|Sleep|Pistol idle (low ready)|Pistol aim|Pistol aim (one hand)|Pistol walk|Pistol run|Pistol sprint|Fighting stance|Sword idle (guard)|Rifle idle (low ready)|Rifle aim idle|Rifle fire (full auto)|Cover idle|Crouch aim idle|Push`.split('|'));
export const ACTIONS = {
  Talk: ['Talk with gestures', 'Talk', 'Wave', 'Point', 'Thumbs up', 'Handshake', 'Bow', 'Phone call', 'Texting', 'Look around'],
  Feel: ['Laugh', 'Laugh hard', 'Cry', 'Cheer', 'Clap', 'Dance (groove)', 'Dance (party bounce)'],
  Do: ['Sit down (chair)', 'Sit idle (chair)', 'Stand up (chair)', 'Pick up (ground)', 'Put down / drop (ground)', 'Use / press', 'Open door', 'Push', 'Take a picture', 'Lean on wall', 'Sweep', 'Write on the board', 'Lie down', 'Sleep'],
  Fight: ['Fighting stance', 'Punch', 'Punch combo (jab, cross, hook)', 'Front kick', 'Roundhouse kick', 'Block (unarmed)', 'Sword slash', 'Sword combo (three cuts)', 'Sword block', 'Pistol aim', 'Pistol fire', 'Rifle aim idle', 'Rifle fire (single)', 'Rifle reload', 'Throw grenade', 'Take cover'],
  React: ['Hit from front', 'Hit from back', 'Shot in the chest', 'Stumble and recover', 'Knockdown', 'Death (fall forward)', 'Death (fall backward)', 'Get up (from back)', 'Get up (from front)'],
  Stunts: ['Jump', 'Running jump', 'Forward roll', 'Side dodge left', 'Side dodge right', 'Running slide', 'Vault over obstacle', 'Climb ladder up', 'Ledge hang', 'Climb up ledge', 'Dive into water'],
};
export const HOLD = /^(Death|Knockdown|Sit |Lie down|Sleep|Lean|Dance|Pistol aim|Rifle aim|Take cover|Dead)/;
export const FULLBODY = /^(Death|Knockdown|Sit |Stand up|Lie|Sleep|Forward roll|Running slide|Jump|Running jump|Vault|Climb|Ledge|Dive|Get up|Side dodge|Front kick|Roundhouse|Stumble|Dance|Lean|Swim|Pick up|Put down|Take cover|Cover)/;
export const STYLES = {
  normal: { name: 'Normal', idle: 'Idle', walk: 'Walk', run: 'Run', strafe: 1 },
  slouch: { name: 'Weary', idle: 'Idle', walk: 'Slouch walk', run: 'Run', strafe: 1 },
  catwalk: { name: 'Confident', idle: 'Idle', walk: 'Model walk (catwalk)', run: 'Run', strafe: 1 },
  crouch: { name: 'Sneaking', idle: 'Crouch idle', walk: 'Crouch walk (aiming)', run: 'Run' },
  carry: { name: 'Carrying', idle: 'Carry idle', walk: 'Carry walk', run: 'Carry walk' },
  pistol: { name: 'Pistol ready', idle: 'Pistol idle (low ready)', walk: 'Pistol walk', run: 'Pistol run' },
  rifle: { name: 'Rifle ready', idle: 'Rifle idle (low ready)', walk: 'Rifle walk (aiming)', run: 'Rifle run' },
  fight: { name: 'Fighting', idle: 'Fighting stance', walk: 'Walk', run: 'Run', strafe: 1 },
  swim: { name: 'Swimming', idle: 'Tread water', walk: 'Swim breaststroke', run: 'Swim forward (front crawl)' },
};
export const MOODS = {
  neutral: {}, happy: { mouthSmile: .9, eyeWideLeft: .15, eyeWideRight: .15, browInnerUp: .2 }, sad: { mouthFrown: .9, browInnerUp: .9, eyeBlinkLeft: .25, eyeBlinkRight: .25 },
  angry: { browDownLeft: 1, browDownRight: 1, mouthFrown: .5, eyeBlinkLeft: .12, eyeBlinkRight: .12 }, scared: { eyeWideLeft: 1, eyeWideRight: 1, browInnerUp: 1, jawOpen: .3 }, surprised: { eyeWideLeft: .9, eyeWideRight: .9, jawOpen: .5, browInnerUp: .7 },
};

// ---- light and ground ----
// sky top, horizon, ground bounce, sun colour/power/elevation/azimuth, ambient, fog, exposure, practical lamps
export const TIMES = {
  day: { name: 'Day', top: '#3f78b8', hor: '#c9dbe6', bot: '#8d8a80', sun: '#fff3dd', p: 3.4, el: 52, az: 35, amb: .75, fog: '#c3d3dc', far: 260, exp: .8, lamp: 0 },
  golden: { name: 'Golden hour', top: '#4a6c99', hor: '#f0b070', bot: '#7d6650', sun: '#ffb566', p: 4.2, el: 11, az: 62, amb: .6, fog: '#dba878', far: 190, exp: .85, lamp: .25 },
  overcast: { name: 'Overcast', top: '#8f9ba5', hor: '#c2c8ca', bot: '#77776f', sun: '#e8eef2', p: 1.1, el: 65, az: 20, amb: 1, fog: '#b4bbbe', far: 130, exp: .85, lamp: 0 },
  dusk: { name: 'Dusk', top: '#1c2a49', hor: '#b0688a', bot: '#3a3440', sun: '#d98ca0', p: 1.1, el: 6, az: -58, amb: .6, fog: '#6f5068', far: 130, exp: 1.05, lamp: .8 },
  night: { name: 'Night', top: '#04070f', hor: '#15233a', bot: '#0a0c10', sun: '#9dbcf0', p: .75, el: 42, az: -40, amb: .5, fog: '#0c1522', far: 100, exp: 1.25, lamp: 1, stars: 1 },
  studio: { name: 'Studio', top: '#8d8d8a', hor: '#a9a9a5', bot: '#8d8d88', sun: '#ffffff', p: 2.4, el: 48, az: 32, amb: 1.7, fog: '#a3a39f', far: 90, exp: .85, lamp: .6 },
  interior: { name: 'Lamplit room', top: '#1d1713', hor: '#3a2d23', bot: '#1c1511', sun: '#ffcf9a', p: .55, el: 60, az: 25, amb: 5, fog: '#1d1713', far: 90, exp: 1.3, lamp: 1 },
};
export const GROUNDS = {
  asphalt: { name: 'Asphalt', c: '#3a3b3d', s: 26, r: .82 }, wet: { name: 'Wet asphalt', c: '#1d1f22', s: 14, r: .2 }, grass: { name: 'Grass', c: '#4d5f2f', s: 40, r: .95 }, wood: { name: 'Floorboards', c: '#6d4a30', s: 16, r: .5, wood: 1 },
  sand: { name: 'Sand', c: '#c3a671', s: 18, r: .95 }, snow: { name: 'Snow', c: '#dfe6ea', s: 8, r: .8 }, stone: { name: 'Stone', c: '#64625c', s: 26, r: .85, tile: 1 }, dirt: { name: 'Dirt', c: '#6b5139', s: 30, r: .95 }, studio: { name: 'Studio floor', c: '#8a8a86', s: 3, r: .7 },
};

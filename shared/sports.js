/**
 * Every activity Kadam knows. Used by the API, the website and the photo script.
 * effort: how speed is shown. "pace" = min/km, "pace100" = min/100 m, "speed" = km/h, null = time only.
 */
const s = (label, group, effort, extra = {}) => ({ label, group, effort, ...extra });

export const GROUPS = { foot: 'On foot', cycle: 'Cycling', water: 'Water', gym: 'Gym and studio', team: 'Courts and teams', snow: 'Snow and ice', outdoor: 'More outdoors' };

export const SPORTS = {
  run: s('Run', 'foot', 'pace'),
  trail_run: s('Trail run', 'foot', 'pace'),
  track_run: s('Track run', 'foot', 'pace'),
  treadmill: s('Treadmill run', 'foot', 'pace', { indoor: true }),
  walk: s('Walk', 'foot', 'pace'),
  hike: s('Hike', 'foot', 'pace'),
  wheelchair: s('Wheelchair', 'foot', 'speed'),

  ride: s('Ride', 'cycle', 'speed'),
  mtb: s('Mountain bike ride', 'cycle', 'speed'),
  gravel: s('Gravel ride', 'cycle', 'speed'),
  ebike: s('E-bike ride', 'cycle', 'speed'),
  handcycle: s('Handcycle', 'cycle', 'speed'),
  virtual_ride: s('Indoor ride', 'cycle', 'speed', { indoor: true }),
  velomobile: s('Velomobile', 'cycle', 'speed'),

  swim: s('Pool swim', 'water', 'pace100', { indoor: true }),
  open_water: s('Open water swim', 'water', 'pace100'),
  row: s('Rowing', 'water', 'speed'),
  kayak: s('Kayaking', 'water', 'speed'),
  canoe: s('Canoeing', 'water', 'speed'),
  sup: s('Stand-up paddling', 'water', 'speed'),
  surf: s('Surfing', 'water', null),
  windsurf: s('Windsurfing', 'water', 'speed'),
  kitesurf: s('Kitesurfing', 'water', 'speed'),
  sail: s('Sailing', 'water', 'speed'),

  yoga: s('Yoga', 'gym', null),
  weights: s('Weight training', 'gym', null, { indoor: true }),
  workout: s('Workout', 'gym', null, { indoor: true }),
  hiit: s('HIIT', 'gym', null),
  crossfit: s('Functional fitness', 'gym', null, { indoor: true }),
  pilates: s('Pilates', 'gym', null, { indoor: true }),
  dance: s('Dance', 'gym', null, { indoor: true }),
  elliptical: s('Elliptical', 'gym', null, { indoor: true }),
  rowing_machine: s('Rowing machine', 'gym', 'speed', { indoor: true }),

  cricket: s('Cricket', 'team', null),
  football: s('Football', 'team', null),
  badminton: s('Badminton', 'team', null),
  kabaddi: s('Kabaddi', 'team', null),
  hockey: s('Hockey', 'team', null),
  basketball: s('Basketball', 'team', null),
  volleyball: s('Volleyball', 'team', null),
  tennis: s('Tennis', 'team', null),
  table_tennis: s('Table tennis', 'team', null, { indoor: true }),
  squash: s('Squash', 'team', null, { indoor: true }),
  padel: s('Padel', 'team', null),
  pickleball: s('Pickleball', 'team', null),

  ski: s('Downhill skiing', 'snow', 'speed'),
  backcountry_ski: s('Ski touring', 'snow', 'speed'),
  nordic_ski: s('Cross-country skiing', 'snow', 'speed'),
  snowboard: s('Snowboarding', 'snow', 'speed'),
  snowshoe: s('Snowshoeing', 'snow', 'pace'),
  ice_skate: s('Ice skating', 'snow', 'speed'),

  climb: s('Rock climbing', 'outdoor', null),
  golf: s('Golf', 'outdoor', null),
  skateboard: s('Skateboarding', 'outdoor', 'speed'),
  inline_skate: s('Inline skating', 'outdoor', 'speed'),
};
export const SPORT_CODES = Object.keys(SPORTS);
export const sportLabel = (code) => SPORTS[code]?.label ?? code;

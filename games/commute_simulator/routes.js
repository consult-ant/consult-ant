// Route data for Commute Simulator: one module per line, in routes/.
//
// Each route lists its stations in running order with a position in km along the line,
// the scenery zones between them, its train and its real weekday timetable in both
// directions. Add another route by adding a module and listing it here: the game builds
// its menus, journey strip and scenery from this.
//
// A route module has: id, operator, name (shown in the Route menu), timetableLabel,
// defaultFrom and defaultTo (station codes), train { name, label (on the bodywork), cars,
// livery, interior }, optional fleet { operator: train } for trains another operator runs on the
// line (each timetable entry then names its operator), stations { CRS: { name, short?, km, style: 'outdoor' | 'underground',
// brick?, modern?, platform?, london? } }, optional delayReasons and delayReasonsRain,
// zones [[fromKm, toKm, type, label?]] and timetables.weekday [{ origin, destination,
// operator?, calls: 'CRS arr dep,...' }].
import thameslink from './routes/thameslink-cambridge-brighton.js';
import greatNorthern from './routes/great-northern-moorgate-welwyn.js';
import southern from './routes/southern-victoria-brighton.js';
import southeastern from './routes/southeastern-charing-cross-tunbridge-wells.js';
import southWestern from './routes/south-western-waterloo-guildford.js';
import c2c from './routes/c2c-fenchurch-street-southend.js';
import greaterAnglia from './routes/greater-anglia-liverpool-street-colchester.js';
import chiltern from './routes/chiltern-marylebone-high-wycombe.js';
import londonNorthwestern from './routes/london-northwestern-euston-milton-keynes.js';
import gwr from './routes/gwr-paddington-reading.js';

export const ROUTES = [thameslink, c2c, chiltern, greatNorthern, greaterAnglia, gwr, londonNorthwestern, southeastern, southern, southWestern];

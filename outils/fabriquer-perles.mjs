// Fabrique jeux/perle-rare/questions.js. À relancer après chaque changement de question :
//   npm install --prefix <dossier> world-countries@5
//   node outils/fabriquer-perles.mjs <dossier>
// Les listes viennent de donnees/pays.js, des frontières de world-countries, ou sont écrites ici à la main.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const ici = new URL('..', import.meta.url);
const charger = async (f, avant = (t) => t) => import('data:text/javascript,' + encodeURIComponent(avant(readFileSync(new URL(f, ici), 'utf8'))));
const { PAYS, REGIONS } = await charger('donnees/pays.js');
const source = 'data:text/javascript,' + encodeURIComponent(readFileSync(new URL('donnees/pays.js', ici), 'utf8'));
const { simplifier } = await charger('donnees/noms.js', (t) => t.replace("'./pays.js'", JSON.stringify(source)));
const monde = createRequire(resolve(process.argv[2], 'x.js'))('world-countries');
const pays = new Map(PAYS.map((p) => [p.code, p]));
const mots = (t) => t.split(/\s+/).filter(Boolean);

// Du pays auquel on pense en premier à celui qu'on oublie toujours, pour une personne qui vit en France.
// C'est une estimation : c'est elle qui fixe la rareté, sauf quand une question a ses propres réponses évidentes.
const CONNUS = mots(`
FR ES IT DE US GB BE CH PT CN JP BR CA RU MA DZ TN AU GR IN MX NL AR EG TR SE NO PL IE UA
DK FI AT KR SN ZA CI TH VN IL IR IQ CU LU HR RO HU CM ID CL PE CO MC ML CD NG KP SA SY LB CZ IS AF NZ
MG PK BG RS PH QA AE LY VA CG VE HT NE KE BF ET BJ TG GN GA TD PS MY EC BO UY SG JM KH AL
RW MR BA SK SI YE JO KW PY SO TZ SD CF GH AD MT CY EE LT LV BD LA NP LK MN CR PA DO GT HN AO MZ NA ZW BW MU
MD ME XK MK BY GE AM KZ MM OM BI DJ UG ZM SC CV UZ AZ MV BH NI SV TW LR SL ER SS GM MW
LI SM GQ BB BS TT FJ GW KM LS BT TM KG TJ SR GY BZ BN PG SZ GD DM VU TL WS TO AG LC VC KN ST SB
PW FM MH KI TV NR`);
if (new Set(CONNUS).size !== 197 || CONNUS.length !== 197) throw new Error(`Il manque des pays connus : ${PAYS.filter((p) => !CONNUS.includes(p.code)).map((p) => p.code)} ; en double : ${CONNUS.filter((c, i) => CONNUS.indexOf(c) !== i)}`);

/* ---------- Frontières ---------- */
const parCca3 = new Map(monde.map((p) => [p.cca3, p.cca2]));
const VOISINS = new Map(PAYS.map((p) => [p.code, new Set(monde.find((x) => x.cca2 === p.code).borders.map((b) => parCca3.get(b)).filter((c) => pays.has(c)))]));
// L'Inde et le Sri Lanka sont séparés par la mer.
VOISINS.get('IN').delete('LK'); VOISINS.get('LK').delete('IN');
for (const [a, v] of VOISINS) for (const b of v) if (!VOISINS.get(b).has(a)) throw new Error(`Frontière à sens unique : ${a} ${b}`);
const ENCLAVES = PAYS.filter((p) => monde.find((x) => x.cca2 === p.code).landlocked).map((p) => p.code);

/* ---------- Questions ---------- */
const questions = {};
// justes : codes acceptés. options : evidents (moins rares ici que d'habitude), aussi (accepté mais discutable, 40 points), alias (test des autres noms), capitale
function question(theme, id, texte, justes, options = {}) {
  if (questions[id]) throw new Error(`En double : ${id}`);
  const liste = [...new Set(typeof justes === 'string' ? mots(justes) : justes)];
  const aussi = mots(options.aussi || '').filter((c) => !liste.includes(c)); const evidents = mots(options.evidents || '');
  for (const c of [...liste, ...aussi, ...evidents]) if (!pays.has(c)) throw new Error(`${id} : ${c}`);
  for (const c of evidents) if (!liste.includes(c)) throw new Error(`${id} : ${c} est évident mais pas juste`);
  if (liste.length < 5) throw new Error(`${id} : seulement ${liste.length} réponses`);
  const rang = (c) => (evidents.includes(c) ? evidents.indexOf(c) - 1000 : CONNUS.indexOf(c));
  const r = { t: theme, q: texte, r: liste.sort((a, b) => rang(a) - rang(b)).join(' ') };
  if (aussi.length) r.m = aussi.join(' ');
  if (options.capitale) r.c = 1;
  // Un autre nom courant peut convenir quand le nom affiché ne convient pas : « Swaziland » commence par S.
  if (options.alias) {
    const autres = {};
    for (const p of PAYS) {
      if (liste.includes(p.code)) continue;
      for (const nom of (options.capitale ? p.capitalesAcceptees : p.variantes)) if (options.alias(nom)) autres[simplifier(nom)] = p.code;
    }
    if (Object.keys(autres).length) r.a = autres;
  }
  questions[id] = r;
}
const sansAccent = (t) => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/œ/g, 'oe');
const nus = (t) => sansAccent(t).replace(/^(les |le |la |l')/, '').replace(/[^a-z]/g, '');

// Noms, en français
const noms = (id, texte, test, options = {}) => question('noms', id, texte, PAYS.filter((p) => test(p.fr)).map((p) => p.code), { alias: test, ...options });
const LETTRES = { A: 'DE DZ AR AU', B: 'BE BR', C: 'CN CA', E: 'ES US', G: 'GR', I: 'IT', K: 'KZ', L: 'LU', M: 'MA MX', N: 'NO', P: 'PT PL', S: 'CH SE SN', T: 'TN TR' };
for (const [l, ev] of Object.entries(LETTRES)) {
  noms(`lettre-${l}`, `Un pays qui commence par ${l}`, (n) => nus(n)[0] === l.toLowerCase(), { evidents: ev });
}
noms('fin-ie', 'Un pays qui finit par « -ie »', (n) => nus(n).endsWith('ie'), { evidents: 'IT DZ TN' });
noms('fin-stan', 'Un pays qui finit par « -stan »', (n) => nus(n).endsWith('stan'), { evidents: 'AF PK' });
noms('fin-a', 'Un pays qui finit par la lettre A', (n) => nus(n).endsWith('a'), { evidents: 'CA CU' });
noms('fin-o', 'Un pays qui finit par la lettre O', (n) => nus(n).endsWith('o'), { evidents: 'MC CG' });
noms('fin-n', 'Un pays qui finit par la lettre N', (n) => nus(n).endsWith('n'), { evidents: 'JP' });
noms('land', 'Un pays dont le nom contient « land »', (n) => nus(n).includes('land'), { evidents: 'IE' });
noms('quatre-lettres', 'Un pays en 4 lettres', (n) => nus(n).length === 4, { evidents: 'CU IR' });
noms('cinq-lettres', 'Un pays en 5 lettres', (n) => nus(n).length === 5, { evidents: 'CN' });
noms('six-lettres', 'Un pays en 6 lettres', (n) => nus(n).length === 6, { evidents: 'FR' });
noms('lettre-double', 'Un pays avec deux fois la même lettre à la suite, sans compter les accents', (n) => /(\p{L})\1/u.test(sansAccent(n)), {});
noms('avec-z', 'Un pays dont le nom contient un Z', (n) => nus(n).includes('z'), {});
noms('avec-y', 'Un pays dont le nom contient un Y', (n) => nus(n).includes('y'), {});
noms('avec-w', 'Un pays dont le nom contient un W', (n) => nus(n).includes('w'), {});
noms('meme-lettre', 'Un pays qui commence et finit par la même lettre', (n) => nus(n)[0] === nus(n).at(-1), {});
noms('nord-sud', 'Un pays avec un point cardinal dans son nom', (n) => /\b(nord|sud|est|ouest|oriental)\b/.test(sansAccent(n)), { evidents: 'ZA KR KP' });
noms('compose', 'Un pays dont le nom contient « et »', (n) => /[\s-]et[\s-]/.test(n), { aussi: 'BA' });
question('noms', 'masculin-e', 'Un pays masculin dont le nom finit par E : on dit « le » ou « au »', 'MX KH MZ ZW BZ SR', { evidents: 'MX' });
question('noms', 'pluriel', 'Un pays au pluriel : on dit « les » ou « aux »', 'US NL AE PH KM SC MV FJ BS SB MH PW', { evidents: 'US NL', aussi: 'TO' });

// Sur la carte
const region = (id, texte, options = {}) => question('carte', id, texte, PAYS.filter((p) => p.region === id).map((p) => p.code), options);
region('afrique-ouest', 'Un pays d\'Afrique de l\'Ouest', { aussi: 'CM TD' });
region('afrique-centrale', 'Un pays d\'Afrique centrale', { aussi: 'RW BI ZM SS' });
region('afrique-est', 'Un pays d\'Afrique de l\'Est', { aussi: 'SD MZ MW ZM MG KM SC MU ZW' });
region('caraibes', 'Un pays des Caraïbes', { aussi: 'BZ GY SR' });
region('moyen-orient', 'Un pays du Moyen-Orient', { aussi: 'EG CY AF' });
region('asie-sud-est', 'Un pays d\'Asie du Sud-Est');
region('balkans', 'Un pays des Balkans', { aussi: 'TR CY HU MD' });
region('oceanie', 'Un pays d\'Océanie', { aussi: 'TL ID' });
region('amerique-sud', 'Un pays d\'Amérique du Sud', { aussi: 'FR' });
region('asie-sud', 'Un pays d\'Asie du Sud', { aussi: 'IR MM' });
question('carte', 'amerique-centrale', 'Un pays d\'Amérique centrale', 'BZ CR GT HN NI PA SV', { aussi: 'MX' });
question('carte', 'afrique', 'Un pays d\'Afrique', PAYS.filter((p) => p.continent === 'afrique').map((p) => p.code));
question('carte', 'asie', 'Un pays d\'Asie', PAYS.filter((p) => p.continent === 'asie').map((p) => p.code), { aussi: 'RU EG CY', evidents: 'CN JP' });
question('carte', 'europe', 'Un pays d\'Europe', PAYS.filter((p) => p.continent === 'europe').map((p) => p.code), { aussi: 'TR GE AM AZ KZ' });

// Voisins comptés en plus quand un bout de territoire lointain les touche.
const voisin = (code, de, aussi = '', evidents = '') => question('carte', `voisin-${code}`, `Un pays voisin ${de}`, [...VOISINS.get(code)], { aussi, evidents });
// La France touche aussi le Brésil et le Suriname (Guyane), et les Pays-Bas (île de Saint-Martin)
question('carte', 'voisin-FR', 'Un pays voisin de la France, outre-mer compris', [...VOISINS.get('FR'), 'BR', 'SR', 'NL'], { evidents: 'ES IT DE BE CH LU MC AD' });
voisin('DE', 'de l\'Allemagne'); voisin('CN', 'de la Chine', '', 'RU IN'); voisin('RU', 'de la Russie', 'US JP', 'UA');
question('carte', 'voisin-BR', 'Un pays voisin du Brésil', [...VOISINS.get('BR'), 'FR'], { evidents: 'AR PE CO VE BO UY PY SR GY' }); voisin('CD', 'de la République démocratique du Congo'); voisin('IR', 'de l\'Iran', '', 'IQ AF');
voisin('TR', 'de la Turquie', '', 'GR SY'); voisin('IN', 'de l\'Inde', 'AF LK', 'PK CN'); voisin('SD', 'du Soudan', '', 'EG SS'); voisin('RS', 'de la Serbie');
voisin('AT', 'de l\'Autriche', '', 'DE CH IT'); voisin('TZ', 'de la Tanzanie', '', 'KE'); voisin('DZ', 'de l\'Algérie', '', 'MA TN'); voisin('SA', 'de l\'Arabie saoudite', 'BH');
voisin('PL', 'de la Pologne', '', 'DE UA'); voisin('HU', 'de la Hongrie'); voisin('NE', 'du Niger', '', 'NG ML'); voisin('UA', 'de l\'Ukraine', '', 'RU PL');
voisin('ML', 'du Mali'); voisin('ZM', 'de la Zambie'); voisin('CM', 'du Cameroun'); voisin('BO', 'de la Bolivie'); voisin('ZA', 'de l\'Afrique du Sud', '', 'NA ZW');
voisin('AF', 'de l\'Afghanistan', 'IN', 'PK IR'); voisin('SY', 'de la Syrie'); voisin('BF', 'du Burkina Faso', '', 'ML CI'); voisin('ET', 'de l\'Éthiopie');

question('carte', 'un-seul-voisin', 'Un pays qui n\'a qu\'un seul pays voisin par la terre', [...VOISINS].filter(([c, v]) => v.size === 1 && !['CA', 'DK'].includes(c)).map(([c]) => c), { aussi: 'CA DK', evidents: 'PT MC VA' });
question('carte', 'huit-voisins', 'Un pays qui a au moins 8 pays voisins', [...VOISINS].filter(([, v]) => v.size >= 8).map(([c]) => c), { evidents: 'RU CN DE FR' });
question('carte', 'sans-voisin', 'Un pays sans aucun voisin par la terre', [...VOISINS].filter(([, v]) => !v.size).map(([c]) => c), { evidents: 'JP AU IS' });
question('carte', 'enclave', 'Un pays sans aucun accès à la mer', ENCLAVES, { evidents: 'CH LU AT' });
question('carte', 'enclave-afrique', 'Un pays d\'Afrique sans accès à la mer', ENCLAVES.filter((c) => pays.get(c).continent === 'afrique'));
question('carte', 'enclave-europe', 'Un pays d\'Europe sans accès à la mer', ENCLAVES.filter((c) => pays.get(c).continent === 'europe'), { evidents: 'CH LU' });
question('carte', 'equateur', 'Un pays traversé par l\'équateur', 'EC CO BR ST GA CG CD UG KE SO ID', { aussi: 'KI MV GQ', evidents: 'EC BR' });
question('carte', 'cancer', 'Un pays traversé par le tropique du Cancer', 'MX BS DZ MR ML NE LY EG SA AE OM IN BD MM CN TW', { aussi: 'MA TD SD', evidents: 'MX' });
question('carte', 'capricorne', 'Un pays traversé par le tropique du Capricorne', 'AR BR CL PY BW MZ MG NA ZA AU', { aussi: 'TO FJ' });
question('carte', 'greenwich', 'Un pays traversé par le méridien de Greenwich', 'GB FR ES DZ ML BF TG GH', { evidents: 'GB FR ES' });
question('carte', 'mediterranee', 'Un pays au bord de la Méditerranée', 'ES FR MC IT MT SI HR BA ME AL GR TR CY SY LB IL PS EG LY TN DZ MA', { aussi: 'GB' });
question('carte', 'mer-noire', 'Un pays au bord de la mer Noire', 'BG GE RO RU TR UA', { evidents: 'UA RU TR' });
question('carte', 'baltique', 'Un pays au bord de la mer Baltique', 'DE DK EE FI LV LT PL RU SE', { evidents: 'SE FI' });
question('carte', 'caspienne', 'Un pays au bord de la mer Caspienne', 'AZ IR KZ RU TM', { evidents: 'RU IR' });
question('carte', 'mer-rouge', 'Un pays au bord de la mer Rouge', 'EG SD ER DJ YE SA IL JO', { aussi: 'SO', evidents: 'EG' });
question('carte', 'golfe-persique', 'Un pays au bord du golfe Persique', 'IR IQ KW SA BH QA AE OM', { evidents: 'IR QA AE' });
question('carte', 'danube', 'Un pays traversé ou bordé par le Danube', 'DE AT SK HU HR RS RO BG MD UA', { evidents: 'AT DE HU' });
question('carte', 'rhin', 'Un pays traversé ou bordé par le Rhin', 'CH LI AT DE FR NL', { aussi: 'IT', evidents: 'DE FR' });
question('carte', 'mekong', 'Un pays traversé ou bordé par le Mékong', 'CN MM LA TH KH VN', { evidents: 'VN' });
question('carte', 'amazonie', 'Un pays qui a un morceau de la forêt amazonienne', 'BR PE CO VE EC BO GY SR FR', { evidents: 'BR PE CO VE EC BO' });
question('carte', 'andes', 'Un pays traversé par la cordillère des Andes', 'AR CL BO PE EC CO VE', { evidents: 'PE CL AR' });
question('carte', 'alpes', 'Un pays qui a un morceau des Alpes', 'FR IT CH LI AT DE SI MC', { aussi: 'HU', evidents: 'FR CH IT' });
question('carte', 'sahara', 'Un pays qui a un morceau du Sahara', 'DZ TD EG LY ML MR MA NE SD TN', { aussi: 'SN BF NG', evidents: 'DZ MA' });
question('carte', 'arctique', 'Un pays qui a un territoire au nord du cercle polaire arctique', 'NO SE FI RU US CA IS DK', { evidents: 'NO RU CA' });
question('carte', 'deux-continents', 'Un pays à cheval sur deux continents', 'RU TR EG KZ AZ GE ID', { evidents: 'TR RU', aussi: 'FR ES US NL PT GB CL YE GR DK PA CY AM IT' });
question('carte', 'deux-oceans', 'Un pays d\'Amérique avec une côte sur l\'Atlantique ou les Caraïbes, et une autre sur le Pacifique', 'US CA MX GT HN NI CR PA CO CL', { aussi: 'AR', evidents: 'US CA MX' });
question('carte', 'ocean-indien', 'Un pays qui a une côte sur l\'océan Indien', 'ZA MZ TZ KE SO MG KM MU SC IN LK BD MM TH MY ID TL AU MV OM YE PK IR', { aussi: 'FR GB SG AE DJ SA EG', evidents: 'IN MG' });
question('carte', 'grand', 'Un pays de plus de 2 millions de km²', 'RU CA CN US BR AU IN AR KZ DZ CD SA', { aussi: 'MX ID DK', evidents: 'RU US CA CN' });
question('carte', 'petit', 'Un pays de moins de 1 000 km²', PAYS.filter((p) => monde.find((x) => x.cca2 === p.code).area < 1000).map((p) => p.code), { evidents: 'VA MC', aussi: 'KM' });

// Le monde
question('monde', 'francais', 'Un pays où le français est langue officielle', 'FR BE CH LU MC CA HT BJ BI CM KM CG CI DJ GA GN GQ MG CD CF RW SN SC TD TG VU', { aussi: 'BF ML NE MU LB MR IT IN', evidents: 'FR BE CH CA' });
question('monde', 'espagnol', 'Un pays où l\'espagnol est langue officielle', 'ES MX GT HN SV NI CR PA CU DO CO VE EC PE BO CL AR UY PY GQ', { evidents: 'ES MX AR' });
question('monde', 'portugais', 'Un pays où le portugais est langue officielle', 'PT BR AO MZ CV GW ST TL GQ', { aussi: 'CN', evidents: 'PT BR' });
question('monde', 'arabe', 'Un pays où l\'arabe est langue officielle', 'DZ BH KM DJ EG IQ JO KW LB LY MR MA OM PS QA SA SO SD SY TN TD AE YE', { aussi: 'ER IL ML' });
question('monde', 'allemand', 'Un pays où l\'allemand est langue officielle', 'DE AT CH LI LU BE', { aussi: 'IT', evidents: 'DE AT CH' });
question('monde', 'charles', 'Un pays dont Charles III est le roi', 'GB CA AU NZ JM BS GD PG SB TV LC VC AG BZ KN', { evidents: 'GB CA AU' });
question('monde', 'monarchie', 'Un pays qui a un roi, une reine, un prince, un émir ou un sultan', 'GB BE NL LU DK NO SE ES MC LI AD MA LS SZ JO SA KW QA BH OM AE MY BN TH KH BT TO CA AU NZ JM BS GD PG SB TV LC VC AG BZ KN', { aussi: 'JP VA WS', evidents: 'GB ES BE MC MA' });
question('monde', 'ue', 'Un pays de l\'Union européenne', 'AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE');
question('monde', 'euro', 'Un pays où on paie en euros', 'AT BE HR CY EE FI FR DE GR IE IT LV LT LU MT NL PT SK SI ES BG AD MC SM VA ME XK');
question('monde', 'dollar', 'Un pays dont la monnaie est un dollar, américain ou non', 'US CA AU NZ SG TW JM BS BB BZ TT GY SR LR NA FJ SB KI TV NR AG DM GD KN LC VC EC SV PW FM MH TL BN', { aussi: 'ZW PA KH', evidents: 'US CA AU' });
question('monde', 'franc', 'Un pays dont la monnaie est un franc (CFA ou autre)', 'CH LI BJ BF CI GW ML NE SN TG CM CF TD CG GQ GA BI RW DJ GN KM CD', { aussi: 'FR', evidents: 'CH SN CI' });
question('monde', 'peso', 'Un pays dont la monnaie est le peso', 'MX AR CL CO CU DO UY PH', { evidents: 'MX AR' });
question('monde', 'dinar', 'Un pays dont la monnaie est le dinar', 'DZ TN LY IQ JO KW BH RS', { aussi: 'MK', evidents: 'DZ TN' });
question('monde', 'livre', 'Un pays dont la monnaie est la livre', 'GB EG LB SY SD SS', { evidents: 'GB' });
question('monde', 'couronne', 'Un pays dont la monnaie est la couronne', 'SE NO DK IS CZ', { evidents: 'SE NO' });
question('monde', 'champion-foot', 'Un pays qui a gagné la Coupe du monde de football masculine', 'BR DE IT AR FR UY GB ES', { evidents: 'FR BR AR DE ES IT' });
question('monde', 'accueil-foot', 'Un pays qui a accueilli la Coupe du monde de football masculine', 'UY IT FR BR CH SE CL GB MX DE ES AR US JP KR ZA RU QA CA', { evidents: 'FR BR QA RU DE ZA' });
question('monde', 'jo-ete', 'Un pays qui a accueilli les Jeux olympiques d\'été', 'GR FR US GB SE BE NL DE FI AU IT JP MX CA RU KR ES CN BR', { evidents: 'FR GB JP CN BR GR US' });
question('monde', 'jo-hiver', 'Un pays qui a accueilli les Jeux olympiques d\'hiver', 'FR CH US DE NO IT AT JP BA CA RU KR CN', { evidents: 'FR IT CN RU CA US' });
question('monde', 'f1', 'Un pays qui a accueilli un Grand Prix de Formule 1 comptant pour le championnat', 'GB IT MC CH BE FR DE ES NL AR MA PT US ZA MX AT CA BR SE JP HU AU MY BH CN TR SG AE KR IN RU AZ SA QA', { aussi: 'SM LU', evidents: 'MC IT GB BE FR ES US NL AU JP BR CA AE SA BH SG AT HU QA MX AZ' });
question('monde', 'urss', 'Un pays qui faisait partie de l\'URSS', 'RU UA BY MD EE LV LT GE AM AZ KZ UZ TM KG TJ', { evidents: 'RU UA' });
question('monde', 'yougoslavie', 'Un pays né de la Yougoslavie', 'RS HR SI BA ME MK XK', { evidents: 'RS HR' });
question('monde', 'g20', 'Un pays membre du G20 à titre individuel', 'ZA DE SA AR AU BR CA CN KR US FR IN ID IT JP MX GB RU TR', { aussi: 'ES', evidents: 'US FR CN DE GB JP' });
question('monde', 'otan', 'Un pays membre de l\'OTAN', 'AL BE BG CA HR CZ DK EE FI FR DE GR HU IS IT LV LT LU ME NL MK NO PL PT RO SK SI ES SE TR GB US', { evidents: 'US FR GB' });
question('monde', 'nucleaire', 'Un pays qui a l\'arme nucléaire', 'US RU GB FR CN IN PK IL KP', { evidents: 'US RU FR CN KP' });
question('monde', 'gauche', 'Un pays où on roule à gauche', 'GB IE MT CY IN PK BD LK NP BT TH MY SG BN ID TL JP MV AU NZ PG FJ SB KI TV TO WS NR ZA NA BW ZW ZM MW MZ TZ KE UG LS SZ MU SC JM BS BB TT GD LC VC AG DM KN GY SR', { evidents: 'GB AU JP IE' });
question('monde', 'cent-millions', 'Un pays de plus de 100 millions d\'habitants', 'IN CN US ID PK NG BR BD RU MX JP ET PH EG CD VN', { evidents: 'CN IN US' });
question('monde', 'moins-un-million', 'Un pays de moins d\'un million d\'habitants', 'ME LU SR CV SB BT MT MV BN BZ BS IS VU BB ST WS LC KI GD FM TO SC AG VC AD DM MH KN LI MC SM PW NR TV VA GY FJ KM', { aussi: 'DJ CY TL SZ', evidents: 'MC VA LU' });

// Drapeaux, relus un par un sur les dessins de donnees/drapeaux.js
const drapeau = (id, texte, justes, options) => question('drapeaux', `drapeau-${id}`, `Un pays dont le drapeau ${texte}`, justes, options);
drapeau('croissant', 'porte un croissant de lune', 'TR TN DZ PK MY MV AZ UZ TM MR KM SG LY NP', { aussi: 'MN HR BN IR', evidents: 'TR TN DZ' });
drapeau('union-jack', 'contient l\'Union Jack', 'GB AU NZ FJ TV', { evidents: 'GB AU' });
drapeau('croix', 'porte une croix bien visible', 'CH GR GE GB SE NO DK FI IS DO DM TO MT SK AU NZ FJ TV', { aussi: 'BI JM RS SM VA MD LI ES ME AD', evidents: 'CH SE NO DK FI' });
drapeau('soleil', 'montre un soleil', 'JP AR UY PH KZ KG MK NA MW RW TW NP AG KI BD MN', { aussi: 'NE EC BO MY MH NR CR SV NI', evidents: 'JP AR' });
drapeau('oiseau', 'porte un oiseau, vrai ou stylisé', 'AL RS ME MD EG MX EC BO ZM UG PG DM KI KZ ZW GT FJ', { evidents: 'AL MX EG' });
drapeau('animal', 'porte un animal qui n\'est pas un oiseau', 'LK BT MX ES FJ MD HR AD ME BO', { aussi: 'VE PE PY MT RS', evidents: 'BT LK' });
drapeau('plante', 'montre un arbre, une feuille ou une autre plante', 'LB CA GQ BZ HT GD CY ER MX DO FJ SM GT TM BO PY EC VU', { aussi: 'PE SV AF MD UZ PT MN AD IL NI AG', evidents: 'CA LB' });
drapeau('arme', 'montre une arme (sabre, lance, machette…)', 'AO MZ SA OM KE SZ LK BB HT GT', { aussi: 'BO EC SV DO BZ', evidents: 'SA KE MZ' });
drapeau('cinq-etoiles', 'compte au moins 5 étoiles', 'US CN BR AU VE HN CV GD DM SG TV XK BA UZ TJ PG SB TM GQ WS', { aussi: 'CR BO', evidents: 'US CN' });
drapeau('une-etoile', 'n\'a qu\'une seule étoile', 'VN SO GH SN CM BF GW MR MA MY TR TN DZ PK CL CU JO DJ TG CF ET MM SS SR TL CD ZW LR KP IL MZ AO LY AZ', { aussi: 'NR MH PY HR MD', evidents: 'MA TR TN VN CU SN CM' });
drapeau('rouge-blanc', 'est seulement rouge et blanc', 'JP PL ID MC AT CH DK TN TR BH GE SG CA PE TO', { aussi: 'QA LV MT', evidents: 'JP CH PL CA' });
drapeau('bleu-blanc-rouge', 'est seulement bleu, blanc et rouge', 'FR NL RU LU CZ US GB TH CU CL PA CR NO IS LR LA KP NP AU NZ TW KH WS', { aussi: 'PY HR SK SI DO HT RS KM', evidents: 'FR US GB NL RU' });
drapeau('noir', 'a une bande, un triangle ou un grand motif noir', 'DE BE EE AE SD SY EG IQ JO KW PS LY YE AF KE UG MZ AO MW ZA TZ BW JM TT BS KN SS VU PG TL AL BN GH GW ST LS AG ZW LC GY BB', { aussi: 'SZ ZM DM KR BZ EC MD RS ME HR FJ BT LK BO SV NI IR', evidents: 'DE BE' });
drapeau('orange', 'a de l\'orange', 'IE CI IN NE AM BT LK ZM CY MH', { aussi: 'ZA KI BW UG BZ', evidents: 'IE CI IN' });
drapeau('vertical', 'a trois bandes verticales', 'FR IT BE IE RO TD ML GN CI SN CM NG PE MX MD AD GT BB VC MN AF', { aussi: 'CA', evidents: 'FR IT BE' });
drapeau('horizontal', 'est fait de trois bandes horizontales, sans aucun dessin', 'DE NL RU LU HU BG AT EE LT AM YE GA SL CO', { aussi: 'LV BO', evidents: 'DE NL RU' });
drapeau('triangle', 'a un triangle qui part du bord gauche', 'CZ CU BS JO PS SD SS ZA PH TL MZ DJ KM GY ER GQ ST VU ZW', { evidents: 'CZ CU PS', aussi: 'KW JM AG' });
drapeau('ecriture', 'porte du texte', 'SA AF IQ IR BR GT NI SV BZ BO DO HT ES EC GQ EG SM MT AD PY BN', { aussi: 'MX VE PE CR', evidents: 'SA BR' });

// Capitales
const capitale = (id, texte, justes, options = {}) => question('capitales', `capitale-${id}`, texte, justes, { ...options, capitale: true });
const CAPITALES = { A: 'GR NL DZ TR', B: 'BE DE HU', D: 'IE SN', K: 'UA', L: 'GB PT', M: 'ES RU', P: 'FR CZ', R: 'IT MA', S: 'KR SE', T: 'JP TN' };
for (const [l, ev] of Object.entries(CAPITALES)) {
  const test = (n) => nus(n)[0] === l.toLowerCase();
  capitale(l, `Une capitale qui commence par ${l}`, PAYS.filter((p) => test(p.capitale)).map((p) => p.code), { evidents: ev, alias: test });
}
const continent = (...c) => PAYS.filter((p) => c.includes(p.continent)).map((p) => p.code);
capitale('afrique', 'Une capitale d\'Afrique', continent('afrique'));
capitale('europe', 'Une capitale d\'Europe', continent('europe'), { aussi: 'TR GE AM AZ' });
capitale('asie', 'Une capitale d\'Asie', continent('asie'), { evidents: 'JP CN', aussi: 'RU CY' });
capitale('amerique-sud', 'Une capitale d\'Amérique du Sud', continent('amerique-sud'), { evidents: 'AR PE BR' });
capitale('amerique-nord', 'Une capitale d\'Amérique du Nord, d\'Amérique centrale ou des Caraïbes', continent('amerique-nord'));
capitale('oceanie', 'Une capitale d\'Océanie', continent('oceanie'));
capitale('comme-pays', 'Une capitale qui porte le nom de son pays, ou presque', 'DZ TN MX GT PA SV BR KW SG MC LU DJ SM VA AD GW ST', { evidents: 'MC LU MX DZ TN', aussi: 'DO' });
capitale('finit-a', 'Une capitale qui finit par la lettre A', PAYS.filter((p) => nus(p.capitale).endsWith('a')).map((p) => p.code), { alias: (n) => nus(n).endsWith('a') });
capitale('deux-mots', 'Une capitale en plusieurs mots', PAYS.filter((p) => /[\s-]/.test(p.capitale)).map((p) => p.code), { alias: (n) => /[\s-]/.test(n), evidents: 'AR IN MY' });
capitale('quatre-lettres', 'Une capitale en 4 lettres', PAYS.filter((p) => nus(p.capitale).length === 4).map((p) => p.code), { alias: (n) => nus(n).length === 4, evidents: 'IT PE' });

const lignes = Object.entries(questions).map(([id, q]) => `  ${JSON.stringify(id)}: ${JSON.stringify(q)},`);
writeFileSync(new URL('jeux/perle-rare/questions.js', ici), `// Fabriqué par outils/fabriquer-perles.mjs : ne pas modifier à la main.
// t : thème, q : question, r : réponses de la plus évidente à la plus rare, m : acceptées mais discutables,
// a : autres noms acceptés, c : la réponse est une capitale
export const QUESTIONS = {
${lignes.join('\n')}
};
`);
if (process.argv[3] === 'voir') for (const [id, q] of Object.entries(questions)) console.log(`${id} [${mots(q.r).length}] ${q.q}\n   ${mots(q.r).map((c) => (q.c ? pays.get(c).capitale : pays.get(c).fr)).join(', ')}${q.a ? `\n   ALIAS ${JSON.stringify(q.a)}` : ''}${q.m ? `\n   aussi ${q.m}` : ''}`);
console.log(`${lignes.length} questions`);

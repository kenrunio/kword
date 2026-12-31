// The spelling languages. English comes with the program; the others are downloaded when asked for, from the
// npm package dictionary-<id> (github.com/wooorm/dictionaries) at the version given here. A file whose
// checksum differs is thrown away.
export type Script = "Latn" | "Hebr" | "Cyrl" | "Grek" | "Arab" | "Armn" | "Geor" | "Hang" | "Deva";
export interface Lang {
  id: string;
  name: string;
  /** What its own speakers call it. */
  own: string;
  script: Script;
  licence: string;
  /** Not part of the program: version, then size and SHA-256 of the two files. */
  get?: { v: string; aff: [number, string]; dic: [number, string] };
}
const L = (id: string, name: string, own: string, script: Script, licence: string, v: string, aff: [number, string], dic: [number, string]): Lang => ({ id, name, own, script, licence, get: { v, aff, dic } });
export const LANGS: Lang[] = [
  { id: "en-US", name: "English (United States)", own: "English", script: "Latn", licence: "MIT and BSD" },
  { id: "en-GB", name: "English (United Kingdom)", own: "English", script: "Latn", licence: "MIT and BSD" },
  L("hy", "Armenian", "հայերեն", "Armn", "LGPL 2.1", "2.0.0", [25543, "aa8b49f32350a0136d112f62ee697c87cdc452256d12a70ef1fea2e7a13b32fb"], [2210856, "53530792b4937e4b8cd387e28ff45884e42742c8218d8ba4510804efcfb81084"]),
  L("eu", "Basque", "euskara", "Latn", "GPL 2.0", "4.0.0", [2729393, "ba68948c642828c80e5b5fc7ea19876bd38ce6f874f4453c662395adca8fef2a"], [2303418, "2f046ed070c11f9dc6f502577462bdc11a0966be50e0d9750823922a22d9e948"]),
  L("bg", "Bulgarian", "български", "Cyrl", "LGPL 2.1", "2.0.0", [58189, "cb6bfc56d6b1e70c812061086d7ec5ad6aaf6d35acd927a035f1cee0188ea477"], [1566242, "44408b1ee50301e8f9a133b0ec92565bb8be49818c444d91821876d447f58906"]),
  L("ca", "Catalan", "català", "Latn", "LGPL 2.1", "3.0.0", [49922, "bfc7d8412c9450ec63e00d13f2153191a11d04868b14d51cf6c50eace71efdb2"], [2876608, "e272aeff4b2d1a92b428a22b52c685292d04936e34dfe7786e27539175cbef2e"]),
  L("hr", "Croatian", "hrvatski", "Latn", "LGPL 2.1", "2.0.0", [96099, "230a7f0ca65159ecf8f3eea4afd79f7436415e83129b1d6b2424892074d8194d"], [732589, "fb436f3a758cd4faf9ef4cd5c2e6e2a1e3abe535ee183095a2f59fd18dad0731"]),
  L("cs", "Czech", "čeština", "Latn", "GPL 2.0", "4.0.0", [112714, "175e02acb4786042a9c87e3cb6d3746e3a5b3079752118c2d4f0bb2c756ce72b"], [3648134, "bbc0a495671c29337279182799e171c173a21ae8968c89dd0fb7c713b40c7832"]),
  L("da", "Danish", "dansk", "Latn", "LGPL 2.1", "6.0.0", [81584, "cb5ef704de0ab8575c883c97981d5d242260c7ebe47b28c15c205443aca15976"], [3719300, "9a12345e1881c96f18cc460dbd062e47509571d5f2a2a9bf041da169856dc19e"]),
  L("nl", "Dutch", "Nederlands", "Latn", "BSD", "2.0.0", [46732, "b430d9cf5f4170d9e5072397927e1402b34aa877d1f4c8fbc00dab6370d87312"], [2489166, "be192fdc36efd39dde0fb9a5a113143e0a906782e81ed68a74a710edced378d0"]),
  L("en-au", "English (Australia)", "English (Australia)", "Latn", "MIT and BSD", "3.0.0", [3086, "8ae1f19d4840d957728ad90555d5a8dff6cc5c046279c95ff0c00fc0a0136c7b"], [554336, "aa07c46571f306b79fc1bc534357ed357af15687381b26f891ba66e8a2caed89"]),
  L("en-ca", "English (Canada)", "English (Canada)", "Latn", "MIT and BSD", "3.0.0", [3086, "8ae1f19d4840d957728ad90555d5a8dff6cc5c046279c95ff0c00fc0a0136c7b"], [551583, "53096689870246a78fa408b1e7a8c49bc140bd466a84a384cfb509445fff7173"]),
  L("en-za", "English (South Africa)", "English (South Africa)", "Latn", "LGPL 2.1", "3.0.0", [35805, "d39436eedc236c02e5d2b904352a51c487e421ca33e803f500713b5a21c007d1"], [596444, "cde2b8460049ec0f87933f56b20396fbb693e322f852b4878706eb5b2acfd768"]),
  L("eo", "Esperanto", "Esperanto", "Latn", "GPL 2.0", "2.0.0", [16322, "a668bb25baccb39a758692a94325c47195a70fe723fe9875d1b3a3b4545412a5"], [382137, "75b09812254cd6b49c2849ed3b92f1c252117906f5a2ce281d25e1798c437ac1"]),
  L("et", "Estonian", "eesti", "Latn", "LGPL 2.1", "2.0.0", [240016, "f568a1003d9d49d377e87e35a4b712a243b4490ef0647992c85169d46ed948e3"], [4457441, "237ff31093ec03c7f992919b8e7c9a4d3df90cdef9859edab571ebff42c9f5e8"]),
  L("fr", "French", "français", "Latn", "MPL 2.0", "3.0.0", [199870, "05a735d34c912e4e381ff08ee7c747923ccf5cf9dca81d8467982fa1ca51c2b7"], [1229133, "984e933237bc1224a48f42828233be9b03228260ef67aa8e2bdddcd03a26230d"]),
  L("gl", "Galician", "galego", "Latn", "GPL 3.0", "3.0.0", [1159910, "e2abc4122548c5f9e914fbbbcbebad3486b1492ac352fef72b95be93e32a0617"], [8636406, "ca5f8d735a13225c1dabab042ddac8c58fd5e820ffba807ba8024d0fa0a68170"]),
  L("ka", "Georgian", "ქართული", "Geor", "MIT", "2.0.0", [63577, "f5c39986659f13d703d0bae0ac8856d58768ce2b8d1f5ab6fb1ca3487c5ede5a"], [3884579, "5963f268e996f1e27e17163873b4d32f41fae2a1e5bef0117126caefe62f5857"]),
  L("de", "German", "Deutsch", "Latn", "GPL 2.0", "3.0.0", [19199, "57fdd1b16aac2131003c91e0cf2a488becb970382a402a9ce089307301cb3ef0"], [1118194, "b5c781a0cf6f285fb6b9b8ab02fbea104b987104a1efdda8a835837e89e3ec77"]),
  L("de-at", "German (Austria)", "Deutsch (Österreich)", "Latn", "GPL 2.0", "3.0.0", [19199, "04ebc966a0b1130d8fc62886bb801e77bf7d6a11accf205954c364d3c0c68864"], [1121822, "02cbbeb74af85497b861b5782413b6c8c8ffab5c9423ef2e92265599b9359870"]),
  L("de-ch", "German (Switzerland)", "Deutsch (Schweiz)", "Latn", "GPL 2.0", "3.0.0", [19199, "11d773a903ece02c71b5094d71dcf3afe27cad0383cfe063fddbde26b8443785"], [1119710, "abb1abcc1951abba255d4e6289e5d44293338ae29d1331dea16c75bd89a43e1c"]),
  L("el", "Greek", "Ελληνικά", "Grek", "LGPL 2.1", "4.0.0", [20058, "5d2e3580af6d3523ac4470335a4b05968e59dddc58e1a7f2b260c81342e80063"], [19421967, "f08daefb302600beb1b345e4fd77f4ecf6617aa080a72efe6ae7eec0ad5b2ac7"]),
  L("he", "Hebrew", "עברית", "Hebr", "AGPL 3.0", "2.0.0", [78883, "e115a0a5014d17a8e904f9d4a67d7992039b396c5fa031eb036a13bf63dfb037"], [5688111, "9bd95042a927e13ab422231e355caa8a7018456e7c49b889f2e6c62ddb5a0552"]),
  L("hu", "Hungarian", "magyar", "Latn", "LGPL 2.1", "3.0.0", [807730, "625a5fb8bf77cf1a4d73288883b8abeff4753f736579a35ec285088fb9098d2c"], [3114250, "b6bda85603bb293de53b6deed5043771b1a61958f76e09aa8058c26e563f63e1"]),
  L("is", "Icelandic", "íslenska", "Latn", "CC BY-SA 3.0", "2.0.0", [309734, "0168050c64a369c55b5aeb61f9dfe484d2aa7512d78bb3fa36779ea24b467c50"], [2454138, "8447594fd7eb1d6d43725c4ca49b00d3f00c4c4f3ac2f2b6dfe3f56eb211d280"]),
  L("ga", "Irish", "Gaeilge", "Latn", "GPL 2.0", "3.0.0", [20537, "1c48edbeb0e4225e612bb92d21f819fec58c9121b236db5ac0bba458982623b7"], [1582329, "3ca59ca30da8875020f83697d9f817d44b4efa02d78fe9fb52a2c5a86527349d"]),
  L("it", "Italian", "italiano", "Latn", "GPL 3.0", "2.0.0", [70020, "5770cd3e16d494c045b4a9a4a9fcd7962577e642d0384a7129c020a12cdd2c79"], [1295754, "b1348fbdb6f441ea9dd7e33b2cfcb96ead39ccd5e48bf894972774cd5aa86abb"]),
  L("ko", "Korean", "한국어", "Hang", "LGPL 2.1", "2.0.0", [11094418, "7b8930ce1357691591a3c38afc9cba787ec6dce0e30d0438bd156c4b4c94dbdf"], [2864525, "ea275b5fe256925a95f9192a173f7c3d3c2480fa748371c64b89d7e0cc531b1d"]),
  L("la", "Latin", "Latina", "Latn", "GPL 2.0", "2.0.0", [441477, "6d78952f21ddd6158227544d573958a3d05b759c6219a2e1ac924daf24210e71"], [1710586, "8e0910e623800110cf9cc70b6adaea813857d02916b7c9a7dd9d9e9dd72a98ef"]),
  L("lv", "Latvian", "latviešu", "Latn", "LGPL 2.1", "2.0.0", [130475, "a11f646c6905d6c96f3218ada4a6cf84129c9e6169720ac1a17f1707940a2890"], [1844831, "bf7d054e28bc5e44df19410f3ed9d5fd8d6a4d8c051676650388c4e8d65c3148"]),
  L("lt", "Lithuanian", "lietuvių", "Latn", "BSD", "2.0.0", [99714, "79c6f8304490d1c8b27ec93e509b2f635d9bb21d45a2d41c15162b18c8ff897c"], [1181184, "a751750b040623cf408cf1a3b6f6336141b55ac9519e54068dbeaa52eb395ccd"]),
  L("lb", "Luxembourgish", "Lëtzebuergesch", "Latn", "EUPL 1.1", "4.0.0", [79066, "0f32ab1e7e9e3a0e6f8ddf2d062897291587d8db60f6b04d0bfbcac14965a643"], [3704091, "fdcfb369bf6d4f38ad0ae3d831e40b55e9c0a97680f2f339e5bed9eecccd96fc"]),
  L("mk", "Macedonian", "македонски", "Cyrl", "GPL 3.0", "2.0.0", [181552, "4774871b7cafa2d59bd2f539be7a2293f4aa2b2e2a331f1d11f8bcb849b4105e"], [2279845, "5008053d3b4e4be163c32b23a9d0551ae7aefceaa7d0760c07f2ebc10af7afb5"]),
  L("mn", "Mongolian", "монгол", "Cyrl", "LPPL 1.3c", "3.0.0", [490281, "a9cca137eecec85b99894abdbe1935ebf9bccae5767f9736538741c72818a5a5"], [17417591, "0fe948e7d1824596fd9e6b4f7ee319c4fc2d8cc3e7fb7fea4961bf33e82adfd3"]),
  L("ne", "Nepali", "नेपाली", "Deva", "LGPL 2.1", "2.0.0", [69405, "0e07d48fbebb6cb7f40d686a9eb9540a949922360d71c6d423a0384ee65f3fc2"], [876717, "dfc130b2ccbaeee54a859bdc512c27107eb6efa6ae5167615a65df83377ba427"]),
  L("nb", "Norwegian (Bokmål)", "norsk bokmål", "Latn", "GPL 2.0", "3.0.0", [17381, "515a1e5f32ffa555d253c827830420dc5bb1d9a59ea9f720729acb0874c6a8c3"], [5349724, "e97fdf7f441b3c46e1d0761a8ad25fa1883d0977d70ea8cb04751cb1c47fa10e"]),
  L("nn", "Norwegian (Nynorsk)", "norsk nynorsk", "Latn", "GPL 2.0", "3.0.0", [13615, "e50821655063f5680a3e4cf775b0a69c87de74bd6d2bbbb5da14ff8de4633beb"], [3338635, "eaf1dc7ee7c848358df9aa231640b054ca4e388f2a870185528e4b229626faa6"]),
  L("fa", "Persian", "فارسی", "Arab", "Apache 2.0", "2.0.0", [5440, "dba0980816354ad969aa46dda0c040eeebda4a9381be331e17eae8647a2a1e1c"], [2575990, "314f31e059994f26e8016c834b14dfd10f74834b3f623a6040265b8f2a9dddab"]),
  L("pl", "Polish", "polski", "Latn", "LGPL 3.0", "2.0.0", [268824, "de7b54a8fa37562d58b481cf3d87a63e3dcc2d74021f6403eb0e4f5df9ecc225"], [4683579, "74b6155391025419967c26913541b55b36d58e80b1028037d4a0b8ddcb18d0b7"]),
  L("pt", "Portuguese (Brazil)", "português (Brasil)", "Latn", "LGPL 3.0", "4.0.0", [979789, "a9f3621b94eb4d6838474bf9982027758e77dcb248815f49409b1a4a477dbd27"], [4477692, "32e2edd83541d58613bcc83ef731a79aadf85ed57e977a16c6b5f711a7a36cee"]),
  L("pt-pt", "Portuguese (Portugal)", "português (Portugal)", "Latn", "LGPL 2.1", "2.0.0", [95089, "975a209fcc892cb382fa5f34a28c391a39668661ce373ae071287809c5fcae24"], [1475328, "fcac21564163586df74ba88cde362bb75560548b35bcaa780558c8f97f43de04"]),
  L("ro", "Romanian", "română", "Latn", "LGPL 2.1", "3.0.0", [55040, "3ee127a667bdec829faee546ae32033e8f10f7c63117f9b572ef03ad9df2b76b"], [2202394, "c26a9356f598a0ae89e7be650f6bdd9ba70acce66b41d7ab14c0c68639b6ed33"]),
  L("ru", "Russian", "русский", "Cyrl", "BSD", "3.0.0", [71236, "38ce7d4af78e211e9bafe4bf7e3d6a2c420591136cb738ec6648f8fdf6524cd7"], [3473191, "f6047416a0204adbecf3a451b874ec8a97ee37e2cbc714466ef04d8dbcc0d6fc"]),
  L("sr", "Serbian (Cyrillic)", "српски", "Cyrl", "LGPL 2.1", "4.0.0", [1296, "10e11edbd55742975f0720b26a2b6669187e9b91fabc5063ee81f0db2f73279f"], [4447970, "8bdbbe464f20a5a600ccad1ff0257883c42bb6170a55440d45b4b39e002f433a"]),
  L("sr-latn", "Serbian (Latin)", "srpski", "Latn", "LGPL 2.1", "4.0.0", [704, "9112fdbd53c8a20ac06397e736884450d61df0c6c5be6f5512210ed58229f939"], [2489827, "a41302b3e707c7a344560bc7df6db739db254f87be0442108a68f4ed2a34782d"]),
  L("sk", "Slovak", "slovenčina", "Latn", "LGPL 2.1", "2.0.0", [99298, "a79dc992b849aa2355db38eea9c4722239993639d77bc81c9c1aa79f213e723c"], [3502147, "b6cdb6fb512c44881cc91329aea0b179840f5f9a3e6cb024c2ab8547f96f5d94"]),
  L("sl", "Slovenian", "slovenščina", "Latn", "LGPL 2.1", "3.0.0", [15054, "511043a4f9c64a966599e3d53fa1f4e9a172a87de4a7a0c2cf327098a3a605d1"], [3084448, "5bac615dbd301ddbefbdaafdae242a89e46605916d77958df22778e770a95b9e"]),
  L("es", "Spanish", "español", "Latn", "LGPL 3.0", "4.0.0", [167135, "892039d59db11d747061b81c3a92a52d48ba0e055b5835af1943cbd3c2fba85b"], [706202, "907f786a8ceb3456722b20ad91dd4dbe99c5c16e45015ea63155e36f26b06d2c"]),
  L("es-ar", "Spanish (Argentina)", "español (Argentina)", "Latn", "LGPL 3.0", "2.0.0", [169460, "9d210c1a32da44bf8a0baa992c2bf3e9ae4730beb392c5e7e948948b48ff5474"], [698035, "f4c9cd45bd56ad670200798f271a33360692ab29bdbc15661ac98fedc03ef714"]),
  L("es-mx", "Spanish (Mexico)", "español (México)", "Latn", "LGPL 3.0", "2.0.0", [158014, "4dc9ddafc140e0fc27a40fe808ff3d77138e12bf3db5748832f03d780aadecfa"], [714044, "bfb17f2e285505fbe7a2d8c1785906e7ed2cd7f6fd6182afb9d8ac0e7e16d202"]),
  L("sv", "Swedish", "svenska", "Latn", "LGPL 3.0", "4.0.0", [18581, "ff8ddb979daa9f128e7489ece5edd666ada7af787933221543b7cecb2b3ed478"], [2344199, "540ff8d0d9b05aae66dd919625d3a0bd25026d1e157027e6602e5dd11a07b645"]),
  L("tr", "Turkish", "Türkçe", "Latn", "MIT", "2.0.0", [240814, "6a390c79b054ad427cf9a6bf6de43463953cc1918e7f727e9dd4ebd4f9702f42"], [9117192, "dc1d8f7724f4aefd117274678de431e4ea1765f2e02e6983b6ca48cbf5a7fc7c"]),
  L("uk", "Ukrainian", "українська", "Cyrl", "GPL 3.0", "4.0.0", [203526, "cd22837ffdbf96d57f3f7c5702f37f9069eb480cb3078668b32e1c69b0549fc1"], [8448957, "38fc49e64b54f7154a045edfd6e51f47ed4cb1e33c013a0e6de942713a82e199"]),
  L("vi", "Vietnamese", "Tiếng Việt", "Latn", "GPL 2.0", "3.0.0", [1081, "0d836ebf1d4f1e9964d931fbb76464b24037b71995c73784166a07c43e2a7ae5"], [39858, "9c56725b43e66de33d28aac8e58124e38247c8b2be34a8469b3113169110256c"]),
  L("cy", "Welsh", "Cymraeg", "Latn", "LGPL 3.0", "2.0.0", [7489, "757c350b84889c4d0711c93760509fe532863079262695c069550f9a9c1c5222"], [888651, "ef8f01db311cf17c617377d22b11f6752b01c65f5457820cc04d877bba6b92ff"]),
];
export const langOf = (id: string) => LANGS.find((l) => l.id === id);
export const fileUrl = (l: Lang, kind: "aff" | "dic") => `https://cdn.jsdelivr.net/npm/dictionary-${l.id}@${l.get!.v}/index.${kind}`;

const SCRIPTS: [Script, RegExp][] = [["Latn", /\p{Script=Latin}/u], ["Hebr", /\p{Script=Hebrew}/u], ["Cyrl", /\p{Script=Cyrillic}/u], ["Arab", /\p{Script=Arabic}/u], ["Grek", /\p{Script=Greek}/u], ["Armn", /\p{Script=Armenian}/u], ["Geor", /\p{Script=Georgian}/u], ["Hang", /\p{Script=Hangul}/u], ["Deva", /\p{Script=Devanagari}/u]];
/** The alphabet a word is written in. */
export const scriptOf = (word: string): Script | null => SCRIPTS.find(([, re]) => re.test(word[0]))?.[0] ?? null;
const HEB = "\\u05d0-\\u05ea\\u05f0-\\u05f2";
const POINTS = "\\u0591-\\u05bd\\u05bf-\\u05c7";
// Hebrew writes abbreviations with a mark inside the word (צה"ל) and foreign sounds with one after a letter (ג'ירפה)
const WORD = new RegExp(`[${HEB}][${HEB}${POINTS}]*(?:["'\u201c\u201d\u201e\u2018\u2019\u05f3\u05f4][${HEB}${POINTS}]+)*(?:(?<=[גזצתץ])['\u2019\u05f3])?|(?!\\p{Script=Hebrew})\\p{L}(?:(?!\\p{Script=Hebrew})[\\p{L}\\p{M}\\u200c\u2019'-]*(?!\\p{Script=Hebrew})[\\p{L}\\p{M}])?`, "gu");
/** The words of a paragraph worth checking: not addresses, codes, capitals or { instructions }. */
export function wordsOf(text: string): { start: number; word: string }[] {
  const skip: [number, number][] = [];
  for (const m of text.matchAll(/\{[^{}]*\}?|(?:https?:\/\/|www\.)\S+|\S+@\S+|\S*[\\/_]\S*\.\S+|\S*\d\S*/g)) skip.push([m.index, m.index + m[0].length]);
  return [...text.matchAll(WORD)]
    .filter((m) => m[0].length > 1 && !/\p{Lu}/u.test(m[0].slice(1).replace(/[-'\u2019]./gu, "")) && !skip.some(([a, b]) => m.index >= a && m.index < b))
    .map((m) => ({ start: m.index, word: m[0] }));
}
/** A word as the dictionaries write it: straight marks, and no vowel points or joiners. */
export const plain = (w: string) => w.replace(/[\u2018\u2019\u05f3]/g, "'").replace(/[\u201c-\u201e\u05f4]/g, '"').replace(/[\u0591-\u05c7]/g, "").replace(/\u200c/g, (z) => (/\p{Script=Arabic}/u.test(w) ? z : ""));

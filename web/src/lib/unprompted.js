/**
 * Words that the site does not show on its own.
 *
 * The source word list is a general dictionary and contains slurs and vulgar slang. This is a
 * research tool, so the words stay in the data, in the tables and in the search. But nobody should
 * meet a slur as an "example word" or a suggestion without asking for it.
 *
 * Only slurs, insults and vulgar slang belong here. Medical, anatomical and sexual health words,
 * and the names of identities such as "lesbian", "gay" or "queer", are ordinary vocabulary.
 * Some entries also have a harmless meaning; hiding them costs little, because the full word
 * still finds them. Spelled as in the data.
 */
const OFFENSIVE = new Set(
  `arse arsed ass assface asshole bastard bitch bitchass bitchy blowjob bollocks boob boobs bullshit
  buttplug cock cripple cunt dickbag dickface dickhead dickmonger dicksucker dipshit doggystyle
  douchebag dyke fag fuck fucker fuckface fuckoff fucktard fuckup fudgepacker goddamnit gringo gypsy
  handjob hardon homo horny humping jackass jerkoff jizz knockers kooch lameass lesbo motherfucker
  nigger nutsack piss pissedoff pissoff prick pussy redneck schlong shit shithead shitter shitty skank
  slut teabagging tit twat vajayjay wank whore`.split(/\s+/),
);

/** Whether a word may appear in a place where the visitor did not ask for it. */
export const showUnprompted = (word) => !OFFENSIVE.has(word);

/** For the test that every entry is really a word of the data. */
export const hiddenWords = [...OFFENSIVE];

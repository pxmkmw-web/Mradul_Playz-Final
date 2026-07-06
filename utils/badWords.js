// Built-in common bad words — checked automatically when wordfilter is ON.
// Server admins can add extra words with /automod wordfilter add:<word>
const BUILT_IN_BAD_WORDS = [
  'fuck','shit','bitch','cunt','dick','pussy','cock','asshole','bastard',
  'motherfucker','faggot','nigger','nigga','whore','slut','retard','piss',
  'ass','damn','crap','prick','twat','wanker','bollocks','arsehole','fag',
  'kike','chink','spic','dyke','tranny','shemale','pedo','pedophile',
];

module.exports = { BUILT_IN_BAD_WORDS };

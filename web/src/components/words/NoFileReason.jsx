/** Why a search cannot give anything, whatever the rest of the word is. */
export function NoFileReason({ letter }) {
  return letter === 'x'
    ? 'There are no words starting with x. In the source data the labelled file for X is a copy of the file for Z, so the X words are missing.'
    : 'The words in this data are English and start with a letter from a to z.';
}

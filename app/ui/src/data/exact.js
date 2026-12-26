/* The one test for Accept. The screen and the keyboard both use it.
   A copy is exact only when every codepoint of it is the printed one: a look-alike, an added or missing character, or another Unicode normal form is not. */
export const isExactCopy = d => d.cols.length > 0 && d.exact === d.cols.length;

/** What each language's file in this folder must have. */

/** A language's starter notes. */
export interface Starter {
  /** The answers' language a new context.md names when the owner gave none. */
  answerLanguage: string;
  /** The global rules a new context.md starts with when the owner gave none. */
  defaultRules: string[];
  /** The rules line of a context.md without rules. */
  emptyRule: string;
  /** context.md, with {name}, {work}, {answerLanguage} and {rules} to fill in. */
  context: string;
  proposals: string;
  lessons: string;
  projectTemplate: string;
}
